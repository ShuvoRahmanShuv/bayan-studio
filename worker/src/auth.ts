/**
 * Bayan Studio V7 — Optional User Accounts, PBKDF2-SHA256 Auth & Strict Per-User Data Isolation
 *
 * Security design:
 * - Passwords hashed via WebCrypto PBKDF2-SHA256 (100,000 iterations, 16-byte random salt) with
 *   constant-time verification. Passwords are NEVER logged or returned.
 * - Opaque 32-byte cryptographically random session tokens; only SHA-256(token) is stored in D1.
 * - Supports both `Authorization: Bearer <token>` and HttpOnly `SameSite=Lax; Secure` cookie auth.
 * - Guest users remain 100% functional without creating an account.
 * - Cloud project sync is strictly opt-in (`cloud_sync_enabled`) and stores subtitle/style metadata
 *   only (<= 256 KB JSON; original videos and audio binaries NEVER touch D1).
 * - Every account-scoped query filters explicitly by authenticated `user_id`.
 */

import { getDailyUsageSnapshot, type DailyUsageSnapshot } from "./dailyQuota";
import type { Env } from "./providers/types";

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const PBKDF2_ITERATIONS = 100_000;
// Pre-baked dummy PBKDF2 hash used on unknown login emails to equalize response latency (anti-enumeration timing defense)
const DUMMY_PBKDF2_HASH =
  "pbkdf2_sha256$100000$0123456789abcdef0123456789abcdef$abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyui",
  "admin123",
  "letmein1",
  "welcome1",
  "bayan123",
  "bayanstudio",
  "00000000",
  "11111111",
  "aaaaaaaa",
]);

export interface AuthUser {
  user_id: string;
  email: string;
  display_name: string;
  email_verified: boolean;
  plan_id: string;
  cloud_sync_enabled: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface PlanConfig {
  plan_id: string;
  display_name: string;
  monthly_audio_minutes: number;
  daily_chunks: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  cloud_sync_allowed: boolean;
  monthly_price_usd: number;
  annual_price_usd: number;
  active_for_checkout: boolean;
}

export interface AccountUsageSnapshot {
  utc_month: string;
  audio_seconds: number;
  audio_minutes: number;
  chunk_count: number;
  translation_reqs: number;
  exports_count: number;
  monthly_audio_limit_minutes: number;
  daily_chunk_limit: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  plan_id: string;
  plan_name: string;
  month_resets_at_utc: string;
  daily?: DailyUsageSnapshot;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export function generateRandomToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 300_000) return false;
  const salt = hexToBytes(parts[2]);
  const expectedHex = parts[3];
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return constantTimeEqualHex(bytesToHex(new Uint8Array(derived)), expectedHex);
}

export function normalizeEmail(raw: string): string {
  return (raw || "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function extractAuthToken(request: Request): string | null {
  const authHdr = request.headers.get("Authorization") || "";
  if (authHdr.startsWith("Bearer ")) {
    const tok = authHdr.slice(7).trim();
    if (tok.length >= 32 && tok.length <= 160) return tok;
  }
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)bayan_session=([a-f0-9]{40,128})/i);
  return match ? match[1] : null;
}

export function buildSessionCookie(token: string, maxAgeSec: number, request?: Request): string {
  const isHttps = !request || request.url.startsWith("https://");
  const sameSite = isHttps ? "None; Secure" : "Lax";
  return `bayan_session=${token}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAgeSec}`;
}

export function nextUtcMonthIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
  return next.toISOString();
}

export async function getPlanConfig(env: Env, planId: string): Promise<PlanConfig> {
  const fallbackMap: Record<string, PlanConfig> = {
    guest: {
      plan_id: "guest",
      display_name: "Guest (No Account)",
      monthly_audio_minutes: 900,
      daily_chunks: 35,
      max_job_duration_sec: 660,
      max_saved_projects: 0,
      cloud_sync_allowed: false,
      monthly_price_usd: 0,
      annual_price_usd: 0,
      active_for_checkout: false,
    },
    free: {
      plan_id: "free",
      display_name: "Free Account",
      monthly_audio_minutes: 1800,
      daily_chunks: 70,
      max_job_duration_sec: 900,
      max_saved_projects: 30,
      cloud_sync_allowed: true,
      monthly_price_usd: 0,
      annual_price_usd: 0,
      active_for_checkout: false,
    },
    credit_pack: {
      plan_id: "credit_pack",
      display_name: "Credit Pack (One-Time · Planned)",
      monthly_audio_minutes: 300,
      daily_chunks: 150,
      max_job_duration_sec: 1800,
      max_saved_projects: 50,
      cloud_sync_allowed: true,
      monthly_price_usd: 1.99,
      annual_price_usd: 1.99,
      active_for_checkout: false,
    },
    creator: {
      plan_id: "creator",
      display_name: "Creator (Planned)",
      monthly_audio_minutes: 1500,
      daily_chunks: 160,
      max_job_duration_sec: 1800,
      max_saved_projects: 150,
      cloud_sync_allowed: true,
      monthly_price_usd: 2.99,
      annual_price_usd: 26.99,
      active_for_checkout: false,
    },
    pro: {
      plan_id: "pro",
      display_name: "Pro Studio (Planned)",
      monthly_audio_minutes: 3600,
      daily_chunks: 320,
      max_job_duration_sec: 3600,
      max_saved_projects: 500,
      cloud_sync_allowed: true,
      monthly_price_usd: 5.99,
      annual_price_usd: 54.99,
      active_for_checkout: false,
    },
  };
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT plan_id, display_name, monthly_audio_minutes, daily_chunks, max_job_duration_sec,
                max_saved_projects, cloud_sync_allowed, monthly_price_usd, annual_price_usd, active_for_checkout
         FROM plan_configs WHERE plan_id = ?`,
      )
        .bind(planId)
        .first<Record<string, unknown>>();
      if (row) {
        return {
          plan_id: String(row.plan_id),
          display_name: String(row.display_name),
          monthly_audio_minutes: Number(row.monthly_audio_minutes),
          daily_chunks: Number(row.daily_chunks),
          max_job_duration_sec: Number(row.max_job_duration_sec),
          max_saved_projects: Number(row.max_saved_projects),
          cloud_sync_allowed: Boolean(row.cloud_sync_allowed),
          monthly_price_usd: Number(row.monthly_price_usd || 0),
          annual_price_usd: Number(row.annual_price_usd || 0),
          active_for_checkout: Boolean(row.active_for_checkout),
        };
      }
    } catch {
      /* fallback */
    }
  }
  return fallbackMap[planId] || fallbackMap.free;
}

export async function listAllPlanConfigs(env: Env): Promise<PlanConfig[]> {
  if (env.DB) {
    try {
      const { results } = await env.DB.prepare(
        `SELECT plan_id, display_name, monthly_audio_minutes, daily_chunks, max_job_duration_sec,
                max_saved_projects, cloud_sync_allowed, monthly_price_usd, annual_price_usd, active_for_checkout
         FROM plan_configs ORDER BY monthly_price_usd ASC, monthly_audio_minutes ASC`,
      ).all<Record<string, unknown>>();
      if (results && results.length) {
        return results.map((row) => ({
          plan_id: String(row.plan_id),
          display_name: String(row.display_name),
          monthly_audio_minutes: Number(row.monthly_audio_minutes),
          daily_chunks: Number(row.daily_chunks),
          max_job_duration_sec: Number(row.max_job_duration_sec),
          max_saved_projects: Number(row.max_saved_projects),
          cloud_sync_allowed: Boolean(row.cloud_sync_allowed),
          monthly_price_usd: Number(row.monthly_price_usd || 0),
          annual_price_usd: Number(row.annual_price_usd || 0),
          active_for_checkout: Boolean(row.active_for_checkout),
        }));
      }
    } catch {
      /* fallback */
    }
  }
  return Promise.all(["guest", "free", "creator", "pro"].map((id) => getPlanConfig(env, id)));
}

export async function authenticateRequest(env: Env, request: Request): Promise<AuthUser | null> {
  if (!env.DB) return null;
  const rawToken = extractAuthToken(request);
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  try {
    const row = await env.DB.prepare(
      `SELECT u.user_id, u.email, u.display_name, u.email_verified, u.plan_id,
              u.cloud_sync_enabled, u.created_at, u.last_login_at, s.expires_at
       FROM auth_sessions s
       JOIN users u ON u.user_id = s.user_id
       WHERE s.token_hash = ?`,
    )
      .bind(tokenHash)
      .first<Record<string, unknown>>();
    if (!row) return null;
    if (Number(row.expires_at) <= now) {
      await env.DB.prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`).bind(tokenHash).run();
      return null;
    }
    return {
      user_id: String(row.user_id),
      email: String(row.email),
      display_name: String(row.display_name || ""),
      email_verified: Boolean(row.email_verified),
      plan_id: String(row.plan_id || "free"),
      cloud_sync_enabled: Boolean(row.cloud_sync_enabled),
      created_at: String(row.created_at),
      last_login_at: row.last_login_at ? String(row.last_login_at) : null,
    };
  } catch {
    return null;
  }
}

export async function registerUser(
  env: Env,
  emailRaw: string,
  password: string,
  displayNameRaw: string,
  userAgent: string,
): Promise<{ ok: true; user: AuthUser; token: string } | { ok: false; code: string; status: number; message: string }> {
  if (!env.DB) return { ok: false, code: "DB_UNAVAILABLE", status: 503, message: "Database temporarily unavailable." };
  const email = normalizeEmail(emailRaw);
  if (!isValidEmail(email)) {
    return { ok: false, code: "INVALID_EMAIL", status: 400, message: "Enter a valid email address." };
  }
  if (!password || password.length < 8 || password.length > 128) {
    return { ok: false, code: "WEAK_PASSWORD", status: 400, message: "Password must be 8–128 characters long." };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) || password.toLowerCase() === email) {
    return {
      ok: false,
      code: "WEAK_PASSWORD",
      status: 400,
      message: "Choose a stronger password that is not a common word or your email address.",
    };
  }
  const displayName = (displayNameRaw || email.split("@")[0]).trim().slice(0, 64);

  const existing = await env.DB.prepare(`SELECT user_id FROM users WHERE email = ?`).bind(email).first();
  if (existing) {
    return { ok: false, code: "EMAIL_EXISTS", status: 409, message: "An account with this email already exists. Sign in instead." };
  }

  const userId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const pwdHash = await hashPassword(password);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO users (user_id, email, display_name, password_hash, email_verified, plan_id, cloud_sync_enabled, created_at, updated_at, last_login_at)
     VALUES (?, ?, ?, ?, 0, 'free', 0, ?, ?, ?)`,
  )
    .bind(userId, email, displayName, pwdHash, nowIso, nowIso, nowIso)
    .run();

  const token = generateRandomToken(32);
  const tokenHash = await sha256Hex(token);
  const uaHash = await sha256Hex(userAgent || "unknown");
  await env.DB.prepare(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at, user_agent_hash, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(tokenHash, userId, Date.now() + SESSION_TTL_MS, uaHash.slice(0, 24), nowIso)
    .run();

  return {
    ok: true,
    token,
    user: {
      user_id: userId,
      email,
      display_name: displayName,
      email_verified: false,
      plan_id: "free",
      cloud_sync_enabled: false,
      created_at: nowIso,
      last_login_at: nowIso,
    },
  };
}

export async function loginUser(
  env: Env,
  emailRaw: string,
  password: string,
  userAgent: string,
  priorToken?: string | null,
): Promise<{ ok: true; user: AuthUser; token: string } | { ok: false; code: string; status: number; message: string }> {
  if (!env.DB) return { ok: false, code: "DB_UNAVAILABLE", status: 503, message: "Database temporarily unavailable." };
  const email = normalizeEmail(emailRaw);
  if (!isValidEmail(email) || !password || password.length > 128) {
    await verifyPassword("dummy-password", DUMMY_PBKDF2_HASH);
    return { ok: false, code: "INVALID_CREDENTIALS", status: 401, message: "Invalid email or password." };
  }
  const row = await env.DB.prepare(
    `SELECT user_id, email, display_name, password_hash, email_verified, plan_id, cloud_sync_enabled, created_at
     FROM users WHERE email = ?`,
  )
    .bind(email)
    .first<Record<string, unknown>>();
  if (!row) {
    // Equalize PBKDF2 computation time on missing account to prevent timing-based email enumeration
    await verifyPassword(password, DUMMY_PBKDF2_HASH);
    return { ok: false, code: "INVALID_CREDENTIALS", status: 401, message: "Invalid email or password." };
  }
  const valid = await verifyPassword(password, String(row.password_hash || ""));
  if (!valid) {
    return { ok: false, code: "INVALID_CREDENTIALS", status: 401, message: "Invalid email or password." };
  }

  // Session rotation / anti-session-fixation: revoke any previously presented token before issuing a fresh one
  if (priorToken) {
    const oldHash = await sha256Hex(priorToken);
    await env.DB.prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`).bind(oldHash).run();
  }

  const nowIso = new Date().toISOString();
  const userId = String(row.user_id);
  const token = generateRandomToken(32);
  const tokenHash = await sha256Hex(token);
  const uaHash = await sha256Hex(userAgent || "unknown");

  await env.DB.prepare(`UPDATE users SET last_login_at = ?, updated_at = ? WHERE user_id = ?`).bind(nowIso, nowIso, userId).run();
  await env.DB.prepare(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at, user_agent_hash, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(tokenHash, userId, Date.now() + SESSION_TTL_MS, uaHash.slice(0, 24), nowIso)
    .run();
  // Clean up expired sessions lazily
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE expires_at < ?`).bind(Date.now()).run();

  return {
    ok: true,
    token,
    user: {
      user_id: userId,
      email: String(row.email),
      display_name: String(row.display_name || ""),
      email_verified: Boolean(row.email_verified),
      plan_id: String(row.plan_id || "free"),
      cloud_sync_enabled: Boolean(row.cloud_sync_enabled),
      created_at: String(row.created_at),
      last_login_at: nowIso,
    },
  };
}

export async function logoutSession(env: Env, request: Request): Promise<void> {
  if (!env.DB) return;
  const rawToken = extractAuthToken(request);
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken);
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export async function logoutAllSessions(env: Env, userId: string): Promise<number> {
  if (!env.DB) return 0;
  const res = await env.DB.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).bind(userId).run();
  return Number(res.meta?.changes || 0);
}

export async function createPasswordResetRequest(
  env: Env,
  emailRaw: string,
): Promise<{ resetIssued: boolean; expiresInMinutes: number; deliveryMode: string }> {
  if (!env.DB) return { resetIssued: false, expiresInMinutes: 30, deliveryMode: "disabled" };
  const email = normalizeEmail(emailRaw);
  const user = await env.DB.prepare(`SELECT user_id FROM users WHERE email = ?`).bind(email).first<{ user_id: string }>();
  if (!user) {
    // Always return identical non-enumerating response
    return { resetIssued: true, expiresInMinutes: 30, deliveryMode: "email_provider_pending" };
  }
  const rawToken = generateRandomToken(24);
  const tokenHash = await sha256Hex(rawToken);
  await env.DB.prepare(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
  )
    .bind(tokenHash, user.user_id, Date.now() + RESET_TOKEN_TTL_MS, new Date().toISOString())
    .run();
  return { resetIssued: true, expiresInMinutes: 30, deliveryMode: "email_provider_pending" };
}

export async function updateAccountSettings(
  env: Env,
  userId: string,
  patch: { display_name?: string; cloud_sync_enabled?: boolean; current_password?: string; new_password?: string },
  userAgent = "",
): Promise<
  | { ok: true; user: AuthUser; passwordChanged?: boolean; newToken?: string }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!env.DB) return { ok: false, status: 503, code: "DB_UNAVAILABLE", message: "Database unavailable." };
  const row = await env.DB.prepare(
    `SELECT user_id, email, display_name, password_hash, email_verified, plan_id, cloud_sync_enabled, created_at, last_login_at
     FROM users WHERE user_id = ?`,
  )
    .bind(userId)
    .first<Record<string, unknown>>();
  if (!row) return { ok: false, status: 404, code: "NOT_FOUND", message: "Account not found." };

  let nextName = String(row.display_name || "");
  if (typeof patch.display_name === "string" && patch.display_name.trim()) {
    nextName = patch.display_name.trim().slice(0, 64);
  }
  let nextSync = Boolean(row.cloud_sync_enabled);
  if (typeof patch.cloud_sync_enabled === "boolean") {
    nextSync = patch.cloud_sync_enabled;
  }
  let nextPwdHash = String(row.password_hash);
  let passwordChanged = false;
  let newToken: string | undefined;
  if (patch.new_password) {
    if (!patch.current_password || !(await verifyPassword(patch.current_password, nextPwdHash))) {
      return { ok: false, status: 401, code: "INVALID_CURRENT_PASSWORD", message: "Current password is incorrect." };
    }
    if (patch.new_password.length < 8 || patch.new_password.length > 128) {
      return { ok: false, status: 400, code: "WEAK_PASSWORD", message: "New password must be 8–128 characters." };
    }
    if (COMMON_WEAK_PASSWORDS.has(patch.new_password.toLowerCase())) {
      return { ok: false, status: 400, code: "WEAK_PASSWORD", message: "Choose a stronger password." };
    }
    nextPwdHash = await hashPassword(patch.new_password);
    passwordChanged = true;
  }

  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE users SET display_name = ?, cloud_sync_enabled = ?, password_hash = ?, updated_at = ? WHERE user_id = ?`,
  )
    .bind(nextName, nextSync ? 1 : 0, nextPwdHash, nowIso, userId)
    .run();

  // Revoke ALL existing sessions on password change and issue one freshly rotated session token
  if (passwordChanged) {
    await env.DB.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).bind(userId).run();
    newToken = generateRandomToken(32);
    const newTokenHash = await sha256Hex(newToken);
    const uaHash = await sha256Hex(userAgent || "unknown");
    await env.DB.prepare(
      `INSERT INTO auth_sessions (token_hash, user_id, expires_at, user_agent_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(newTokenHash, userId, Date.now() + SESSION_TTL_MS, uaHash.slice(0, 24), nowIso)
      .run();
  }

  return {
    ok: true,
    passwordChanged,
    newToken,
    user: {
      user_id: userId,
      email: String(row.email),
      display_name: nextName,
      email_verified: Boolean(row.email_verified),
      plan_id: String(row.plan_id || "free"),
      cloud_sync_enabled: nextSync,
      created_at: String(row.created_at),
      last_login_at: row.last_login_at ? String(row.last_login_at) : null,
    },
  };
}

export async function deleteUserAccount(env: Env, userId: string): Promise<boolean> {
  if (!env.DB) return false;
  const ownerKey = `user:${userId}`;
  await env.DB.prepare(`DELETE FROM user_projects WHERE user_id = ?`).bind(userId).run();
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).bind(userId).run();
  await env.DB.prepare(`DELETE FROM password_reset_tokens WHERE user_id = ?`).bind(userId).run();
  await env.DB.prepare(`DELETE FROM account_usage WHERE user_id = ?`).bind(userId).run();
  await env.DB.prepare(`DELETE FROM billing_subscriptions WHERE user_id = ?`).bind(userId).run();
  try {
    await env.DB.prepare(`DELETE FROM daily_usage_ledger WHERE identity_key = ?`).bind(ownerKey).run();
    await env.DB.prepare(`DELETE FROM usage_reservations WHERE identity_key = ?`).bind(ownerKey).run();
    await env.DB.prepare(`DELETE FROM user_credit_balances WHERE user_id = ?`).bind(userId).run();
    await env.DB.prepare(`DELETE FROM job_owners WHERE owner_key = ?`).bind(ownerKey).run();
  } catch {
    /* additive v8.3 tables may not exist in older local envs */
  }
  await env.DB.prepare(`DELETE FROM users WHERE user_id = ?`).bind(userId).run();
  return true;
}

export async function getAccountUsage(env: Env, user: AuthUser): Promise<AccountUsageSnapshot> {
  const utcMonth = new Date().toISOString().slice(0, 7);
  const [plan, daily] = await Promise.all([
    getPlanConfig(env, user.plan_id),
    getDailyUsageSnapshot(env, {
      identityKey: `user:${user.user_id}`,
      identityType: "account",
      planId: user.plan_id,
      userId: user.user_id,
    }),
  ]);
  let audioSec = 0;
  let chunkCount = 0;
  let trReqs = 0;
  let expCount = 0;
  if (env.DB) {
    const row = await env.DB.prepare(
      `SELECT audio_seconds, chunk_count, translation_reqs, exports_count
       FROM account_usage WHERE user_id = ? AND utc_month = ?`,
    )
      .bind(user.user_id, utcMonth)
      .first<Record<string, unknown>>();
    if (row) {
      audioSec = Number(row.audio_seconds || 0);
      chunkCount = Number(row.chunk_count || 0);
      trReqs = Number(row.translation_reqs || 0);
      expCount = Number(row.exports_count || 0);
    }
  }
  return {
    utc_month: utcMonth,
    audio_seconds: Math.round(audioSec * 100) / 100,
    audio_minutes: Number((audioSec / 60).toFixed(2)),
    chunk_count: chunkCount,
    translation_reqs: trReqs,
    exports_count: expCount,
    monthly_audio_limit_minutes: plan.monthly_audio_minutes,
    daily_chunk_limit: plan.daily_chunks,
    max_job_duration_sec: plan.max_job_duration_sec,
    max_saved_projects: plan.max_saved_projects,
    plan_id: plan.plan_id,
    plan_name: plan.display_name,
    month_resets_at_utc: nextUtcMonthIso(),
    daily,
  };
}

export async function recordAccountUsage(
  env: Env,
  userId: string,
  delta: { audioSeconds?: number; chunks?: number; translationReqs?: number; exports?: number },
): Promise<void> {
  if (!env.DB) return;
  const utcMonth = new Date().toISOString().slice(0, 7);
  const nowIso = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO account_usage (user_id, utc_month, audio_seconds, chunk_count, translation_reqs, exports_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, utc_month) DO UPDATE SET
         audio_seconds = ROUND(audio_seconds + excluded.audio_seconds, 2),
         chunk_count = chunk_count + excluded.chunk_count,
         translation_reqs = translation_reqs + excluded.translation_reqs,
         exports_count = exports_count + excluded.exports_count,
         updated_at = excluded.updated_at`,
    )
      .bind(
        userId,
        utcMonth,
        Math.max(0, delta.audioSeconds || 0),
        Math.max(0, delta.chunks || 0),
        Math.max(0, delta.translationReqs || 0),
        Math.max(0, delta.exports || 0),
        nowIso,
      )
      .run();
  } catch {
    /* non-fatal */
  }
}

// Strict per-user project CRUD (NEVER cross-user accessible)
export interface UserProjectRecord {
  project_id: string;
  title: string;
  source_language: string;
  target_language: string;
  duration_sec: number;
  caption_count: number;
  asr_provider: string | null;
  translation_provider: string | null;
  style_json: string;
  segments_json: string;
  created_at: string;
  updated_at: string;
}

export async function listUserProjects(env: Env, userId: string): Promise<UserProjectRecord[]> {
  if (!env.DB) return [];
  const { results } = await env.DB.prepare(
    `SELECT project_id, title, source_language, target_language, duration_sec, caption_count,
            asr_provider, translation_provider, style_json, segments_json, created_at, updated_at
     FROM user_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100`,
  )
    .bind(userId)
    .all<UserProjectRecord>();
  return results || [];
}

export async function getUserProjectById(env: Env, userId: string, projectId: string): Promise<UserProjectRecord | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(
    `SELECT project_id, title, source_language, target_language, duration_sec, caption_count,
            asr_provider, translation_provider, style_json, segments_json, created_at, updated_at
     FROM user_projects WHERE user_id = ? AND project_id = ?`,
  )
    .bind(userId, projectId)
    .first<UserProjectRecord>();
  return row || null;
}

export async function upsertUserProject(
  env: Env,
  user: AuthUser,
  proj: {
    projectId: string;
    title: string;
    sourceLanguage: string;
    targetLanguage: string;
    durationSec: number;
    captionCount: number;
    asrProvider?: string | null;
    translationProvider?: string | null;
    styleJson: string;
    segmentsJson: string;
  },
): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  if (!env.DB) return { ok: false, status: 503, code: "DB_UNAVAILABLE", message: "Database unavailable." };
  if (!user.cloud_sync_enabled) {
    return {
      ok: false,
      status: 403,
      code: "CLOUD_SYNC_DISABLED",
      message: "Enable opt-in Cloud Project Sync in Account Settings before syncing projects.",
    };
  }
  if (proj.segmentsJson.length + proj.styleJson.length > 262_144) {
    return {
      ok: false,
      status: 413,
      code: "PROJECT_TOO_LARGE",
      message: "Synced project subtitle metadata exceeds the 256 KB limit (videos stay strictly local).",
    };
  }
  const plan = await getPlanConfig(env, user.plan_id);
  const existing = await getUserProjectById(env, user.user_id, proj.projectId);
  if (!existing) {
    const cntRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM user_projects WHERE user_id = ?`)
      .bind(user.user_id)
      .first<{ cnt: number }>();
    if (Number(cntRow?.cnt || 0) >= plan.max_saved_projects) {
      return {
        ok: false,
        status: 429,
        code: "PROJECT_LIMIT_REACHED",
        message: `Your ${plan.display_name} plan allows up to ${plan.max_saved_projects} cloud-synced projects. Delete an old synced project to make room.`,
      };
    }
  }
  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO user_projects
       (project_id, user_id, title, source_language, target_language, duration_sec, caption_count, asr_provider, translation_provider, style_json, segments_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(project_id, user_id) DO UPDATE SET
       title = excluded.title,
       source_language = excluded.source_language,
       target_language = excluded.target_language,
       duration_sec = excluded.duration_sec,
       caption_count = excluded.caption_count,
       asr_provider = COALESCE(excluded.asr_provider, asr_provider),
       translation_provider = COALESCE(excluded.translation_provider, translation_provider),
       style_json = excluded.style_json,
       segments_json = excluded.segments_json,
       updated_at = excluded.updated_at`,
  )
    .bind(
      proj.projectId,
      user.user_id,
      proj.title.slice(0, 120),
      proj.sourceLanguage.slice(0, 16),
      proj.targetLanguage.slice(0, 16),
      Math.max(0, proj.durationSec),
      Math.max(0, proj.captionCount),
      proj.asrProvider || null,
      proj.translationProvider || null,
      proj.styleJson,
      proj.segmentsJson,
      nowIso,
      nowIso,
    )
    .run();
  return { ok: true };
}

export async function renameUserProject(env: Env, userId: string, projectId: string, newTitle: string): Promise<boolean> {
  if (!env.DB) return false;
  const clean = newTitle.trim().slice(0, 120);
  if (!clean) return false;
  const res = await env.DB.prepare(
    `UPDATE user_projects SET title = ?, updated_at = ? WHERE user_id = ? AND project_id = ?`,
  )
    .bind(clean, new Date().toISOString(), userId, projectId)
    .run();
  return Boolean(res.meta?.changes && res.meta.changes > 0);
}

export async function duplicateUserProject(
  env: Env,
  user: AuthUser,
  sourceProjectId: string,
): Promise<{ ok: true; project_id: string; title: string } | { ok: false; status: number; code: string; message: string }> {
  const src = await getUserProjectById(env, user.user_id, sourceProjectId);
  if (!src) return { ok: false, status: 404, code: "NOT_FOUND", message: "Project not found." };
  const newId = `proj_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const newTitle = `${src.title.replace(/\s*\(Copy\)$/i, "")} (Copy)`.slice(0, 120);
  const res = await upsertUserProject(env, user, {
    projectId: newId,
    title: newTitle,
    sourceLanguage: src.source_language,
    targetLanguage: src.target_language,
    durationSec: src.duration_sec,
    captionCount: src.caption_count,
    asrProvider: src.asr_provider,
    translationProvider: src.translation_provider,
    styleJson: src.style_json,
    segmentsJson: src.segments_json,
  });
  if (!res.ok) return res;
  return { ok: true, project_id: newId, title: newTitle };
}

export async function deleteUserProject(env: Env, userId: string, projectId: string): Promise<boolean> {
  if (!env.DB) return false;
  const res = await env.DB.prepare(`DELETE FROM user_projects WHERE user_id = ? AND project_id = ?`)
    .bind(userId, projectId)
    .run();
  return Boolean(res.meta?.changes && res.meta.changes > 0);
}

export async function exportFullUserData(env: Env, user: AuthUser): Promise<Record<string, unknown>> {
  const [usage, projects] = await Promise.all([
    getAccountUsage(env, user),
    listUserProjects(env, user.user_id),
  ]);
  return {
    exported_at_utc: new Date().toISOString(),
    account: user,
    current_month_usage: usage,
    synced_projects: projects.map((p) => ({
      ...p,
      style: safeJsonParse(p.style_json, {}),
      segments: safeJsonParse(p.segments_json, []),
    })),
    privacy_note: "Original video and audio binaries are never stored on Bayan Studio servers and therefore remain solely on your device.",
  };
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
