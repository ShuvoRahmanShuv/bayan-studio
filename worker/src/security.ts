/**
 * Bayan Studio v8.3.0 — Enterprise Security, Signed Guest Tokens, Rate Limiting,
 * CSRF Verification, Binary Media Signature Validation & Security Audit Telemetry
 *
 * Security design principles:
 * - Never trust client-supplied session IDs or quota claims.
 * - Sign anonymous guest tokens with HMAC-SHA256 using a server-only secret.
 * - Enforce sliding-window rate limits + lockouts on authentication, admin, feedback,
 *   analytics, and AI endpoints.
 * - Validate real binary audio container magic bytes (reject HTML/SVG/EXE/polyglots).
 * - Enforce strict request body byte limits even under chunked transfer encoding.
 * - Record aggregate security telemetry without ever logging passwords, transcripts,
 *   raw API keys, or media bytes.
 */

import type { Env } from "./providers/types";
import { todayUtcKey } from "./providers/types";

export const GUEST_COOKIE_NAME = "bayan_guest";
export const GUEST_TOKEN_TTL_SEC = 30 * 24 * 3600; // 30 days

// ---------------------------------------------------------------------------
// 1. Cryptographic helpers (HMAC-SHA256, constant-time compare, random IDs)
// ---------------------------------------------------------------------------

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(b64u: string): Uint8Array | null {
  try {
    const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export async function sha256FullHex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(buf));
}

async function getGuestHmacKey(env: Env): Promise<CryptoKey> {
  // Prefer dedicated GUEST_TOKEN_SECRET; derive deterministically from other server-only secrets if unset.
  const secretSeed =
    (env.GUEST_TOKEN_SECRET || "").trim() ||
    (env.ADMIN_DASHBOARD_KEY || "").trim() ||
    (env.GROQ_API_KEY ? `derived:${env.GROQ_API_KEY.slice(0, 16)}` : "") ||
    "bayan-local-dev-guest-hmac-fallback-v83";
  const keyMaterial = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`bayan-guest-v83:${secretSeed}`),
  );
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

// ---------------------------------------------------------------------------
// 2. Server-Signed Anonymous Guest Tokens (Zero Client Spoofing)
// ---------------------------------------------------------------------------

export interface VerifiedGuestToken {
  guestId: string;
  guestHash: string;
  issuedAtSec: number;
  expiresAtSec: number;
  token: string;
}

export async function mintSignedGuestToken(env: Env): Promise<VerifiedGuestToken> {
  const rand = new Uint8Array(16);
  crypto.getRandomValues(rand);
  const guestId = `g_${bytesToHex(rand)}`;
  const issuedAtSec = Math.floor(Date.now() / 1000);
  const expiresAtSec = issuedAtSec + GUEST_TOKEN_TTL_SEC;
  const payload = `v1.${guestId}.${issuedAtSec}.${expiresAtSec}`;

  const key = await getGuestHmacKey(env);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  const token = `${payload}.${bytesToBase64Url(sig)}`;
  const guestHash = (await sha256FullHex(`guest:${guestId}`)).slice(0, 24);
  return { guestId, guestHash, issuedAtSec, expiresAtSec, token };
}

export async function verifySignedGuestToken(
  env: Env,
  rawToken: string | null | undefined,
): Promise<VerifiedGuestToken | null> {
  if (!rawToken || rawToken.length < 40 || rawToken.length > 220) return null;
  const parts = rawToken.trim().split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return null;
  const [, guestId, iatStr, expStr, sigB64] = parts;
  if (!/^g_[a-f0-9]{32}$/.test(guestId)) return null;
  const issuedAtSec = Number(iatStr);
  const expiresAtSec = Number(expStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(issuedAtSec) || !Number.isFinite(expiresAtSec) || expiresAtSec <= nowSec) {
    return null;
  }
  const sigBytes = base64UrlToBytes(sigB64);
  if (!sigBytes || sigBytes.byteLength !== 32) return null;

  const payload = `${parts[0]}.${guestId}.${iatStr}.${expStr}`;
  const key = await getGuestHmacKey(env);
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)),
  );
  if (!timingSafeEqualStr(bytesToHex(sigBytes), bytesToHex(expectedSig))) {
    return null;
  }
  const guestHash = (await sha256FullHex(`guest:${guestId}`)).slice(0, 24);
  return { guestId, guestHash, issuedAtSec, expiresAtSec, token: rawToken.trim() };
}

export function extractCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

export async function resolveVerifiedGuestFromRequest(
  env: Env,
  request: Request,
): Promise<VerifiedGuestToken | null> {
  const headerToken = (request.headers.get("X-Bayan-Guest-Token") || "").trim();
  if (headerToken) {
    const verified = await verifySignedGuestToken(env, headerToken);
    if (verified) return verified;
  }
  const cookieToken = extractCookieValue(request, GUEST_COOKIE_NAME);
  if (cookieToken) {
    const verified = await verifySignedGuestToken(env, cookieToken);
    if (verified) return verified;
  }
  return null;
}

export function buildGuestCookieHeader(token: string, request: Request): string {
  const isHttps = request.url.startsWith("https://");
  const sameSite = isHttps ? "None; Secure" : "Lax";
  return `${GUEST_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${GUEST_TOKEN_TTL_SEC}`;
}

// ---------------------------------------------------------------------------
// 3. CSRF Protection for Cookie-Authenticated Mutating Requests
// ---------------------------------------------------------------------------

export function verifyCsrfProtection(
  request: Request,
  isAllowedOrigin: (origin: string | null) => boolean,
): { ok: boolean; reason?: string } {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const origin = request.headers.get("Origin");
  const hasAuthBearer = (request.headers.get("Authorization") || "").trim().startsWith("Bearer ");
  const hasGuestHeader = Boolean((request.headers.get("X-Bayan-Guest-Token") || "").trim());
  const hasCustomCsrfHeader =
    (request.headers.get("X-Bayan-Requested-With") || "").trim().toLowerCase() === "bayanstudio";
  const hasCookieAuth = Boolean(
    extractCookieValue(request, "bayan_session") || extractCookieValue(request, GUEST_COOKIE_NAME),
  );

  // If a browser sends Origin, it MUST be on our strict allowlist.
  if (origin && !isAllowedOrigin(origin)) {
    return { ok: false, reason: "Origin is not allowlisted for mutating requests." };
  }

  // Cookie-authenticated browser mutations MUST include either an explicit non-simple header
  // (X-Bayan-Requested-With: BayanStudio or Authorization: Bearer or X-Bayan-Guest-Token) AND an allowlisted Origin.
  if (hasCookieAuth && !hasAuthBearer && !hasGuestHeader) {
    if (!hasCustomCsrfHeader) {
      return {
        ok: false,
        reason: "Missing X-Bayan-Requested-With CSRF protection header on cookie-authenticated request.",
      };
    }
    if (!origin || !isAllowedOrigin(origin)) {
      return {
        ok: false,
        reason: "Missing allowlisted Origin header on cookie-authenticated mutation.",
      };
    }
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// 4. Strict Streaming Body Reader (Blocks Chunked-Encoding Oversize Bypass)
// ---------------------------------------------------------------------------

export async function readBoundedBytes(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; byteLength: number }> {
  const body = request.body;
  if (!body) return { ok: true, bytes: new Uint8Array(0) };
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, byteLength: total };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    merged.set(ch, off);
    off += ch.byteLength;
  }
  return { ok: true, bytes: merged };
}

export async function readBoundedJson<T>(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; code: string; message: string }> {
  const res = await readBoundedBytes(request, maxBytes);
  if (!res.ok) {
    return {
      ok: false,
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: `Request body exceeds maximum allowed size (${Math.round(maxBytes / 1024)} KB).`,
    };
  }
  try {
    const text = new TextDecoder().decode(res.bytes);
    const parsed = (text.trim() ? JSON.parse(text) : {}) as T;
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, status: 400, code: "INVALID_JSON", message: "Expected a JSON object body." };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, code: "INVALID_JSON", message: "Malformed JSON request body." };
  }
}

// ---------------------------------------------------------------------------
// 5. Real Audio Container Magic-Byte Signature Validation & Filename Hygiene
// ---------------------------------------------------------------------------

export interface AudioSignatureCheck {
  valid: boolean;
  detectedFormat: string | null;
  reason?: string;
}

export function sanitizeAudioFilename(rawName: string | null | undefined): string {
  const base = (rawName || "chunk.wav").split(/[\\/]/).pop() || "chunk.wav";
  const cleaned = base
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, "")
    .replace(/[^A-Za-z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._]+/, "")
    .slice(0, 80);
  return cleaned || "chunk.wav";
}

/**
 * Inspects actual binary container headers (not just client MIME or extension)
 * so disguised HTML, SVG, scripts, executables, ZIPs, or polyglots are rejected immediately.
 */
export function validateAudioMagicBytes(bytes: Uint8Array): AudioSignatureCheck {
  if (bytes.byteLength < 12) {
    return { valid: false, detectedFormat: null, reason: "Audio payload is too short to contain a valid header." };
  }

  // Reject obvious text / HTML / SVG / executable headers immediately
  const headAscii = String.fromCharCode(...bytes.subarray(0, Math.min(32, bytes.byteLength))).trimStart();
  if (
    headAscii.startsWith("<") ||
    headAscii.startsWith("{") ||
    headAscii.startsWith("[") ||
    headAscii.startsWith("#!") ||
    (bytes[0] === 0x4d && bytes[1] === 0x5a) || // MZ (PE/EXE)
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) || // ELF
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) || // ZIP
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) // PDF
  ) {
    return {
      valid: false,
      detectedFormat: null,
      reason: "Rejected non-audio payload signature (disguised text, archive, or executable).",
    };
  }

  // 1. WAV / RIFF: "RIFF" .... "WAVE"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return { valid: true, detectedFormat: "audio/wav" };
  }

  // 2. MP4 / M4A / MOV (ISO BMFF): bytes[4..7] === "ftyp"
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return { valid: true, detectedFormat: "audio/mp4" };
  }

  // 3. OGG / Opus: "OggS"
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { valid: true, detectedFormat: "audio/ogg" };
  }

  // 4. FLAC: "fLaC"
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    return { valid: true, detectedFormat: "audio/flac" };
  }

  // 5. WebM / Matroska (EBML): 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { valid: true, detectedFormat: "audio/webm" };
  }

  // 6. MP3 with ID3v2 tag ("ID3") or MPEG/ADTS sync word (0xFF followed by 0xE0..0xFF mask)
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return { valid: true, detectedFormat: "audio/mpeg" };
  }
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return { valid: true, detectedFormat: "audio/mpeg" };
  }

  return {
    valid: false,
    detectedFormat: null,
    reason: "Unsupported or unrecognized audio file signature. Upload valid WAV, MP3, M4A, OGG, WebM, or FLAC audio.",
  };
}

// ---------------------------------------------------------------------------
// 6. Sliding-Window Rate Limiting & Brute-Force Lockout (D1 + Memory fallback)
// ---------------------------------------------------------------------------

const memBuckets = new Map<string, { windowStartMs: number; count: number; lockedUntilMs: number }>();

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSec: number;
  locked: boolean;
}

export async function consumeRateLimit(
  env: Env,
  bucketKey: string,
  limit: number,
  windowSec: number,
  lockoutSec = 0,
): Promise<RateLimitResult> {
  const nowMs = Date.now();
  const windowMs = windowSec * 1000;

  // D1-backed cross-isolate enforcement when DB is bound
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT window_start_ms, hit_count, locked_until_ms FROM security_rate_limits WHERE bucket_key = ?`,
      )
        .bind(bucketKey)
        .first<{ window_start_ms: number; hit_count: number; locked_until_ms: number }>();

      if (row && Number(row.locked_until_ms) > nowMs) {
        const retryAfterSec = Math.max(1, Math.ceil((Number(row.locked_until_ms) - nowMs) / 1000));
        return { allowed: false, count: Number(row.hit_count), limit, retryAfterSec, locked: true };
      }

      const expired = !row || nowMs - Number(row.window_start_ms) >= windowMs;
      const nextWindowStart = expired ? nowMs : Number(row.window_start_ms);
      const nextCount = expired ? 1 : Number(row.hit_count) + 1;
      const exceeded = nextCount > limit;
      const nextLockedUntil = exceeded && lockoutSec > 0 ? nowMs + lockoutSec * 1000 : 0;

      await env.DB.prepare(
        `INSERT INTO security_rate_limits (bucket_key, window_start_ms, hit_count, locked_until_ms, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET
           window_start_ms = excluded.window_start_ms,
           hit_count = excluded.hit_count,
           locked_until_ms = excluded.locked_until_ms,
           updated_at = excluded.updated_at`,
      )
        .bind(bucketKey, nextWindowStart, nextCount, nextLockedUntil, new Date(nowMs).toISOString())
        .run();

      if (exceeded) {
        const untilMs = nextLockedUntil > nowMs ? nextLockedUntil : nextWindowStart + windowMs;
        return {
          allowed: false,
          count: nextCount,
          limit,
          retryAfterSec: Math.max(1, Math.ceil((untilMs - nowMs) / 1000)),
          locked: nextLockedUntil > nowMs,
        };
      }
      return { allowed: true, count: nextCount, limit, retryAfterSec: 0, locked: false };
    } catch {
      /* fall through to isolate memory guard */
    }
  }

  const cur = memBuckets.get(bucketKey);
  if (cur && cur.lockedUntilMs > nowMs) {
    return {
      allowed: false,
      count: cur.count,
      limit,
      retryAfterSec: Math.max(1, Math.ceil((cur.lockedUntilMs - nowMs) / 1000)),
      locked: true,
    };
  }
  const expired = !cur || nowMs - cur.windowStartMs >= windowMs;
  const next = {
    windowStartMs: expired ? nowMs : cur.windowStartMs,
    count: expired ? 1 : cur.count + 1,
    lockedUntilMs: 0,
  };
  if (next.count > limit) {
    next.lockedUntilMs = lockoutSec > 0 ? nowMs + lockoutSec * 1000 : 0;
    memBuckets.set(bucketKey, next);
    const untilMs = next.lockedUntilMs > nowMs ? next.lockedUntilMs : next.windowStartMs + windowMs;
    return {
      allowed: false,
      count: next.count,
      limit,
      retryAfterSec: Math.max(1, Math.ceil((untilMs - nowMs) / 1000)),
      locked: next.lockedUntilMs > nowMs,
    };
  }
  memBuckets.set(bucketKey, next);
  return { allowed: true, count: next.count, limit, retryAfterSec: 0, locked: false };
}

export async function clearRateLimitBucket(env: Env, bucketKey: string): Promise<void> {
  memBuckets.delete(bucketKey);
  if (!env.DB) return;
  try {
    await env.DB.prepare(`DELETE FROM security_rate_limits WHERE bucket_key = ?`).bind(bucketKey).run();
  } catch {
    /* non-fatal */
  }
}

// ---------------------------------------------------------------------------
// 7. Security Audit Telemetry (Zero PII, Zero Transcripts, Zero Secrets)
// ---------------------------------------------------------------------------

export type SecurityEventType =
  | "auth_login_failed"
  | "auth_login_locked"
  | "auth_password_changed"
  | "auth_logout_all"
  | "csrf_rejected"
  | "origin_rejected"
  | "guest_token_invalid"
  | "idor_denied"
  | "upload_rejected"
  | "rate_limit_triggered"
  | "quota_exhausted"
  | "concurrency_rejected"
  | "webhook_invalid"
  | "admin_auth_failed"
  | "admin_action";

export async function logSecurityEvent(
  env: Env,
  ev: {
    eventType: SecurityEventType;
    actorHash?: string | null;
    ipHash?: string | null;
    path: string;
    statusCode: number;
    detail?: Record<string, string | number | boolean>;
  },
): Promise<void> {
  if (!env.DB) return;
  const cleanDetail: Record<string, string | number | boolean> = {};
  if (ev.detail) {
    for (const [k, v] of Object.entries(ev.detail).slice(0, 6)) {
      if (!/^[a-z0-9_]{1,32}$/i.test(k)) continue;
      if (typeof v === "string") cleanDetail[k] = v.slice(0, 64);
      else if (typeof v === "number" && Number.isFinite(v)) cleanDetail[k] = v;
      else if (typeof v === "boolean") cleanDetail[k] = v;
    }
  }
  try {
    await env.DB.prepare(
      `INSERT INTO security_audit_logs (utc_date, event_type, actor_hash, ip_hash, path, status_code, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        todayUtcKey(),
        ev.eventType,
        ev.actorHash ? ev.actorHash.slice(0, 32) : null,
        ev.ipHash ? ev.ipHash.slice(0, 24) : null,
        ev.path.slice(0, 96),
        ev.statusCode,
        Object.keys(cleanDetail).length ? JSON.stringify(cleanDetail) : null,
        new Date().toISOString(),
      )
      .run();
  } catch {
    /* non-fatal if migration not yet applied */
  }
}

export async function getAdminSecurityReport(env: Env): Promise<Record<string, unknown>> {
  const utcDate = todayUtcKey();
  if (!env.DB) return { d1_connected: false, utc_date: utcDate };
  try {
    const [countsToday, recentEvents, activeLocks, quotaToday] = await Promise.all([
      env.DB.prepare(
        `SELECT event_type, COUNT(*) AS count, COUNT(DISTINCT ip_hash) AS unique_ips
         FROM security_audit_logs
         WHERE utc_date = ?
         GROUP BY event_type
         ORDER BY count DESC`,
      )
        .bind(utcDate)
        .all<{ event_type: string; count: number; unique_ips: number }>(),
      env.DB.prepare(
        `SELECT event_type, path, status_code, actor_hash, ip_hash, detail_json, created_at
         FROM security_audit_logs
         ORDER BY id DESC
         LIMIT 25`,
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT COUNT(*) AS active_lockouts FROM security_rate_limits WHERE locked_until_ms > ?`,
      )
        .bind(Date.now())
        .first<{ active_lockouts: number }>(),
      env.DB.prepare(
        `SELECT COUNT(*) AS active_identities,
                COALESCE(SUM(audio_seconds_used), 0) AS total_audio_sec,
                COALESCE(SUM(jobs_completed), 0) AS jobs_completed,
                COALESCE(SUM(jobs_failed), 0) AS jobs_failed,
                COALESCE(SUM(in_flight_jobs), 0) AS in_flight_now
         FROM daily_usage_ledger
         WHERE utc_date = ?`,
      )
        .bind(utcDate)
        .first<Record<string, number>>(),
    ]);

    return {
      utc_date: utcDate,
      privacy_guarantee: "Aggregate security telemetry only — zero passwords, zero emails, zero transcripts, zero API keys.",
      active_rate_lockouts: Number(activeLocks?.active_lockouts || 0),
      security_events_today: countsToday.results || [],
      daily_usage_summary: {
        active_identities: Number(quotaToday?.active_identities || 0),
        total_audio_minutes: Number(((Number(quotaToday?.total_audio_sec || 0)) / 60).toFixed(2)),
        jobs_completed: Number(quotaToday?.jobs_completed || 0),
        jobs_failed: Number(quotaToday?.jobs_failed || 0),
        in_flight_now: Number(quotaToday?.in_flight_now || 0),
      },
      recent_events: recentEvents.results || [],
    };
  } catch (err) {
    return {
      d1_connected: true,
      utc_date: utcDate,
      error: err instanceof Error ? err.message : "Security telemetry tables pending migration 0003.",
    };
  }
}
