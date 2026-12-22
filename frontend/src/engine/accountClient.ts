/**
 * Bayan Studio V7 — Optional Account Auth, Strictly Isolated Cloud Sync & Privacy-Safe Analytics Client
 *
 * - Guest users never have to sign in; local-first IndexedDB storage remains primary.
 * - Cloud project sync is strictly opt-in (`user.cloud_sync_enabled === true`) and stores
 *   subtitle/style metadata only (original video and audio binaries stay strictly on-device).
 * - Analytics events send allowlisted funnel event names only — zero media, audio, or transcript content.
 */

import {
  DEFAULT_CLOUD_API_BASE,
  type DailyUsageSnapshotClient,
  ensureSignedGuestSession,
  getCloudSessionId,
  getStoredGuestToken,
  setCachedDailyUsage,
  setStoredGuestToken,
} from "./cloudAiClient";

const AUTH_TOKEN_KEY = "bayan_v7_auth_token";

export interface V7UserProfile {
  user_id: string;
  email: string;
  display_name: string;
  email_verified: boolean;
  plan_id: string;
  cloud_sync_enabled: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface V7PlanInfo {
  plan_id: string;
  display_name: string;
  daily_audio_minutes?: number;
  target_daily_audio_minutes?: number;
  monthly_fair_use_minutes?: number;
  monthly_audio_minutes?: number;
  daily_chunks?: number;
  max_concurrent_jobs?: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  cloud_sync_allowed: boolean;
  monthly_price_usd: number;
  annual_price_usd: number;
  one_time_price_usd?: number;
  credit_pack_minutes?: number;
  active_for_checkout: boolean;
}

export interface V7AccountUsage {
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
  daily?: DailyUsageSnapshotClient;
}

export interface V7AuthSessionState {
  authenticated: boolean;
  user: V7UserProfile | null;
  plan: V7PlanInfo | null;
  usage: V7AccountUsage | null;
  daily_usage?: DailyUsageSnapshotClient | null;
}

export interface V7SyncedProject {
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

export function getStoredAuthToken(): string | null {
  try {
    const t = localStorage.getItem(AUTH_TOKEN_KEY);
    return t && t.length >= 32 ? t : null;
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    /* ignore storage limits */
  }
}

export function getAuthHeaders(): Record<string, string> {
  const tok = getStoredAuthToken();
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const guestTok = getStoredGuestToken();
  const headers: Record<string, string> = {
    "X-Bayan-Requested-With": "BayanStudio",
    "X-Bayan-Session": getCloudSessionId(),
    ...(guestTok ? { "X-Bayan-Guest-Token": guestTok } : {}),
    ...getAuthHeaders(),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const rotatedGuest = resp.headers.get("X-Bayan-Guest-Token");
  if (rotatedGuest) setStoredGuestToken(rotatedGuest);
  const text = await resp.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  if (!resp.ok) {
    throw new Error(String(parsed.message || `Request failed (HTTP ${resp.status})`));
  }
  return parsed as T;
}

export async function fetchDailyUsageSnapshot(): Promise<DailyUsageSnapshotClient | null> {
  try {
    const res = await apiJson<{ authenticated: boolean; guest_token?: string; daily_usage?: DailyUsageSnapshotClient }>(
      "/v1/usage/daily",
      { method: "GET" },
    );
    if (res.guest_token) setStoredGuestToken(res.guest_token);
    if (res.daily_usage) setCachedDailyUsage(res.daily_usage);
    return res.daily_usage || null;
  } catch {
    return null;
  }
}

export async function fetchAuthSession(): Promise<V7AuthSessionState> {
  try {
    const res = await apiJson<V7AuthSessionState>("/v1/auth/me", { method: "GET" });
    if (!res.authenticated && !res.daily_usage) {
      const gs = await ensureSignedGuestSession();
      return { ...res, daily_usage: gs.dailyUsage };
    }
    if (res.daily_usage) setCachedDailyUsage(res.daily_usage);
    return res;
  } catch {
    return { authenticated: false, user: null, plan: null, usage: null, daily_usage: null };
  }
}

export async function registerAccount(
  email: string,
  password: string,
  displayName: string,
): Promise<V7AuthSessionState> {
  const res = await apiJson<{ authenticated: boolean; user: V7UserProfile; token: string; usage: V7AccountUsage }>(
    "/v1/auth/register",
    {
      method: "POST",
      body: JSON.stringify({ email, password, display_name: displayName }),
    },
  );
  if (res.token) setStoredAuthToken(res.token);
  if (res.usage?.daily) setCachedDailyUsage(res.usage.daily);
  return { authenticated: true, user: res.user, plan: null, usage: res.usage, daily_usage: res.usage?.daily || null };
}

export async function loginAccount(email: string, password: string): Promise<V7AuthSessionState> {
  const res = await apiJson<{ authenticated: boolean; user: V7UserProfile; token: string; usage: V7AccountUsage }>(
    "/v1/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
  );
  if (res.token) setStoredAuthToken(res.token);
  if (res.usage?.daily) setCachedDailyUsage(res.usage.daily);
  return { authenticated: true, user: res.user, plan: null, usage: res.usage, daily_usage: res.usage?.daily || null };
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiJson("/v1/auth/logout", { method: "POST" });
  } finally {
    setStoredAuthToken(null);
  }
}

export async function logoutAllAccountSessions(): Promise<number> {
  try {
    const res = await apiJson<{ ok: boolean; revoked_sessions?: number }>("/v1/auth/logout-all", { method: "POST" });
    return Number(res.revoked_sessions || 0);
  } finally {
    setStoredAuthToken(null);
  }
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiJson<{ message: string }>("/v1/auth/password-reset-request", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function updateAccountProfile(patch: {
  display_name?: string;
  cloud_sync_enabled?: boolean;
  current_password?: string;
  new_password?: string;
}): Promise<{ user: V7UserProfile; usage: V7AccountUsage; token?: string }> {
  const res = await apiJson<{ user: V7UserProfile; usage: V7AccountUsage; token?: string }>("/v1/account", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  if (res.token) setStoredAuthToken(res.token);
  return res;
}

export async function exportAccountDataJson(): Promise<void> {
  const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/account/export`, {
    method: "GET",
    headers: { "X-Bayan-Session": getCloudSessionId(), ...getAuthHeaders() },
    credentials: "include",
  });
  if (!resp.ok) throw new Error(`Export failed (HTTP ${resp.status})`);
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bayan-studio-account-export.json";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function permanentlyDeleteAccount(): Promise<void> {
  await apiJson("/v1/account", { method: "DELETE" });
  setStoredAuthToken(null);
}

export async function listAccountCloudProjects(): Promise<{
  cloud_sync_enabled: boolean;
  projects: V7SyncedProject[];
}> {
  return apiJson("/v1/account/projects", { method: "GET" });
}

export async function syncProjectToAccountCloud(payload: {
  projectId: string;
  title: string;
  sourceLanguage: string;
  targetLanguage: string;
  durationSec: number;
  asrProvider?: string;
  translationProvider?: string;
  style: unknown;
  segments: Array<{ start_sec: number; end_sec: number; original_text: string; english_text: string }>;
}): Promise<boolean> {
  if (!getStoredAuthToken()) return false;
  try {
    const compactSegs = payload.segments.slice(0, 450).map((s) => ({
      start_sec: s.start_sec,
      end_sec: s.end_sec,
      original_text: s.original_text,
      translated_text: s.english_text,
    }));
    await apiJson(`/v1/account/projects/${encodeURIComponent(payload.projectId)}`, {
      method: "PUT",
      body: JSON.stringify({
        title: payload.title,
        source_language: payload.sourceLanguage,
        target_language: payload.targetLanguage,
        duration_sec: payload.durationSec,
        caption_count: compactSegs.length,
        asr_provider: payload.asrProvider,
        translation_provider: payload.translationProvider,
        style: payload.style,
        segments: compactSegs,
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function renameAccountCloudProject(projectId: string, title: string): Promise<void> {
  if (!getStoredAuthToken()) return;
  await apiJson(`/v1/account/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function duplicateAccountCloudProject(projectId: string): Promise<void> {
  if (!getStoredAuthToken()) return;
  await apiJson(`/v1/account/projects/${encodeURIComponent(projectId)}/duplicate`, {
    method: "POST",
  });
}

export async function deleteAccountCloudProject(projectId: string): Promise<void> {
  if (!getStoredAuthToken()) return;
  await apiJson(`/v1/account/projects/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });
}

export async function previewUpgradePlan(planId: "creator" | "pro" | "credit_pack"): Promise<{ checkout_live: boolean; message: string }> {
  return apiJson("/v1/billing/checkout-preview", {
    method: "POST",
    body: JSON.stringify({ plan_id: planId }),
  });
}

export function trackProductEvent(
  event:
    | "homepage_visit"
    | "studio_launch"
    | "project_created"
    | "transcription_completed"
    | "translation_completed"
    | "translation_partial"
    | "provider_fallback"
    | "job_failed"
    | "mp4_exported"
    | "export_failed"
    | "download_failed"
    | "installer_download_clicked"
    | "account_registered"
    | "return_visit"
    | "upgrade_interest",
  meta?: Record<string, string | number | boolean>,
): void {
  try {
    const guestTok = getStoredGuestToken();
    void fetch(`${DEFAULT_CLOUD_API_BASE}/v1/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bayan-Requested-With": "BayanStudio",
        "X-Bayan-Session": getCloudSessionId(),
        ...(guestTok ? { "X-Bayan-Guest-Token": guestTok } : {}),
        ...getAuthHeaders(),
      },
      credentials: "include",
      keepalive: true,
      body: JSON.stringify({ event, meta }),
    }).catch(() => undefined);
  } catch {
    /* non-blocking analytics */
  }
}
