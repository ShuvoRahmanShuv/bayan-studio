/**
 * Bayan Studio v5.2 — Lightweight Cloud AI Client (Cloudflare Worker Gateway)
 *
 * Designed for 3 GB–6 GB Android phones & mobile browsers:
 * - Zero local AI weights downloaded or loaded in RAM
 * - Streams compact mono audio chunks (<= 60s, < 2.2 MB each) — never uploads full video frames
 * - Explicit user privacy consent (Zero Data Retention on Cloudflare Workers AI)
 * - Idempotent job IDs per chunk so retries never burn extra free quota
 * - Graceful free-quota exhaustion & retry UX (zero paid fallback, zero billing)
 */
import type {
  CloudAiRoutingPrefs,
  CloudAsrProviderChoice,
  CloudEnginePreset,
  CloudMtProviderChoice,
  CloudProviderSnapshot,
  CloudProvidersCatalog,
  GlossaryEntry,
  WordTiming,
} from "../types";
import {
  isNativeAndroidMediaAvailable,
  nativeCleanupTempFiles,
  nativeExtractAudioChunks,
  nativeUploadAudioChunk,
} from "./nativeAndroidBridge";
import {
  computeSpeechCoverageSummary,
  deduplicateOverlapCues,
  detectSpeechRegions,
  findMissingSpeechGaps,
  planOverlappingVadChunks,
  type SpeechCoverageSummary,
  type VadSpeechRegion,
} from "./vadGapEngine";

export const DEFAULT_CLOUD_API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CLOUD_API_URL ||
  "https://bayan-studio-api.bayan-studio.workers.dev";

const SESSION_STORAGE_KEY = "bayan_cloud_session_id_v1";
const GUEST_TOKEN_STORAGE_KEY = "bayan_signed_guest_token_v83";
const CONSENT_STORAGE_KEY = "bayan_cloud_ai_consent_v1";
const BYOK_SESSION_STORAGE_KEY = "bayan_byok_session_v1";
const ROUTING_PREFS_STORAGE_KEY = "bayan_cloud_routing_prefs_v1";

export interface DailyUsageSnapshotClient {
  utc_date: string;
  identity_type: "guest" | "account";
  plan_id: string;
  plan_name: string;
  daily_audio_limit_minutes: number;
  target_daily_audio_minutes: number;
  monthly_fair_use_minutes: number;
  audio_seconds_used: number;
  audio_minutes_used: number;
  audio_seconds_reserved: number;
  remaining_seconds: number;
  remaining_minutes: number;
  credit_minutes_remaining: number;
  jobs_completed: number;
  jobs_failed: number;
  in_flight_jobs: number;
  max_concurrent_jobs: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  cloud_pool_tier: string;
  resets_at_utc: string;
  resets_at_bst_label: string;
  seconds_until_reset: number;
  usage_policy_summary: string;
}

let cachedDailyUsage: DailyUsageSnapshotClient | null = null;

export function getStoredGuestToken(): string | null {
  try {
    const t = localStorage.getItem(GUEST_TOKEN_STORAGE_KEY);
    return t && t.startsWith("v1.") && t.length >= 40 ? t : null;
  } catch {
    return null;
  }
}

export function setStoredGuestToken(token: string | null): void {
  try {
    if (token && token.startsWith("v1.")) localStorage.setItem(GUEST_TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(GUEST_TOKEN_STORAGE_KEY);
  } catch {
    /* ignore storage limits */
  }
}

export function getCachedDailyUsage(): DailyUsageSnapshotClient | null {
  return cachedDailyUsage;
}

export function setCachedDailyUsage(snap: DailyUsageSnapshotClient | null): void {
  cachedDailyUsage = snap;
}

/**
 * Formats the next UTC midnight quota reset clearly in the visitor's local timezone
 * and explicitly shows Bangladesh Time (06:00 AM BST, UTC+6).
 */
export function formatDailyResetLabel(resetsAtUtcIso?: string): string {
  const iso = resetsAtUtcIso || new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1, 0, 0, 0)).toISOString();
  try {
    const dt = new Date(iso);
    const localTime = new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(dt);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz === "Asia/Dhaka") {
      return `Resets 06:00 AM BST (00:00 UTC)`;
    }
    return `Resets ${localTime} · 06:00 AM BST`;
  } catch {
    return "Resets 00:00 UTC · 06:00 AM BST";
  }
}

/**
 * Ensures this browser/app holds a valid server-signed HMAC-SHA256 guest token before
 * making anonymous Cloud AI or guest metadata requests (replaces spoofable X-Bayan-Session).
 */
export async function ensureSignedGuestSession(forceRefresh = false): Promise<{
  token: string | null;
  dailyUsage: DailyUsageSnapshotClient | null;
}> {
  const existing = getStoredGuestToken();
  if (existing && !forceRefresh && cachedDailyUsage) {
    return { token: existing, dailyUsage: cachedDailyUsage };
  }
  try {
    const headers: Record<string, string> = {
      "X-Bayan-Requested-With": "BayanStudio",
    };
    if (existing) headers["X-Bayan-Guest-Token"] = existing;
    const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/guest/session`, {
      method: "POST",
      headers,
      credentials: "include",
    });
    if (!resp.ok) return { token: existing, dailyUsage: cachedDailyUsage };
    const data = (await resp.json()) as {
      guest_token?: string;
      daily_usage?: DailyUsageSnapshotClient;
    };
    if (data.guest_token) setStoredGuestToken(data.guest_token);
    if (data.daily_usage) cachedDailyUsage = data.daily_usage;
    return { token: data.guest_token || existing, dailyUsage: data.daily_usage || cachedDailyUsage };
  } catch {
    return { token: existing, dailyUsage: cachedDailyUsage };
  }
}

export const DEFAULT_CLOUD_ROUTING_PREFS: CloudAiRoutingPrefs = {
  preset: "auto",
  asrProvider: "auto",
  asrModel: "auto",
  mtProvider: "auto",
  mtModel: "auto",
  allowFallback: true,
  geminiConsentGranted: false,
  openRouterConsentGranted: false,
};

export function getCloudAiRoutingPrefs(): CloudAiRoutingPrefs {
  try {
    const raw = localStorage.getItem(ROUTING_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CLOUD_ROUTING_PREFS };
    const parsed = JSON.parse(raw) as Partial<CloudAiRoutingPrefs>;
    const validAsr: CloudAsrProviderChoice[] = ["auto", "groq", "cloudflare", "qwen", "gemini", "azure"];
    const validMt: CloudMtProviderChoice[] = ["auto", "groq", "cloudflare", "gemini", "openrouter", "sambanova"];
    const validPresets: CloudEnginePreset[] = ["auto", "groq", "cloudflare", "qwen", "gemini", "openrouter", "azure", "custom"];
    return {
      preset: parsed.preset && validPresets.includes(parsed.preset) ? parsed.preset : "auto",
      asrProvider: parsed.asrProvider && validAsr.includes(parsed.asrProvider) ? parsed.asrProvider : "auto",
      asrModel: typeof parsed.asrModel === "string" && parsed.asrModel.trim() ? parsed.asrModel.trim() : "auto",
      mtProvider: parsed.mtProvider && validMt.includes(parsed.mtProvider) ? parsed.mtProvider : "auto",
      mtModel: typeof parsed.mtModel === "string" && parsed.mtModel.trim() ? parsed.mtModel.trim() : "auto",
      allowFallback: parsed.allowFallback !== false,
      geminiConsentGranted: parsed.geminiConsentGranted === true,
      openRouterConsentGranted: parsed.openRouterConsentGranted === true,
    };
  } catch {
    return { ...DEFAULT_CLOUD_ROUTING_PREFS };
  }
}

export function setCloudAiRoutingPrefs(patch: Partial<CloudAiRoutingPrefs>): CloudAiRoutingPrefs {
  const next: CloudAiRoutingPrefs = { ...getCloudAiRoutingPrefs(), ...patch };
  try {
    localStorage.setItem(ROUTING_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
  void syncRoutingPrefsToCloudD1(next);
  return next;
}

export function applyCloudProviderPreset(preset: CloudEnginePreset): CloudAiRoutingPrefs {
  const cur = getCloudAiRoutingPrefs();
  if (preset === "auto") {
    return setCloudAiRoutingPrefs({
      preset: "auto",
      asrProvider: "auto",
      asrModel: "auto",
      mtProvider: "auto",
      mtModel: "auto",
    });
  }
  if (preset === "groq") {
    return setCloudAiRoutingPrefs({
      preset: "groq",
      asrProvider: "groq",
      asrModel: cur.asrProvider === "groq" && cur.asrModel === "whisper-large-v3" ? "whisper-large-v3" : "whisper-large-v3-turbo",
      mtProvider: "groq",
      mtModel: "openai/gpt-oss-120b",
    });
  }
  if (preset === "cloudflare") {
    return setCloudAiRoutingPrefs({
      preset: "cloudflare",
      asrProvider: "cloudflare",
      asrModel: "@cf/openai/whisper-large-v3-turbo",
      mtProvider: "cloudflare",
      mtModel: "@cf/meta/llama-4-scout-17b-16e-instruct",
    });
  }
  if (preset === "qwen") {
    return setCloudAiRoutingPrefs({
      preset: "qwen",
      asrProvider: "qwen",
      asrModel: "qwen-audio-3.1-asr-flash",
      mtProvider: "auto",
      mtModel: "auto",
    });
  }
  if (preset === "gemini") {
    return setCloudAiRoutingPrefs({
      preset: "gemini",
      asrProvider: "gemini",
      asrModel: "gemini-3.5-transcribe",
      mtProvider: "gemini",
      mtModel: "gemini-3.5-flash-lite",
    });
  }
  if (preset === "openrouter") {
    // OpenRouter is strictly text translation only — NEVER audio transcription
    return setCloudAiRoutingPrefs({
      preset: "openrouter",
      asrProvider: "auto",
      asrModel: "auto",
      mtProvider: "openrouter",
      mtModel:
        cur.mtProvider === "openrouter" && (cur.mtModel === "openrouter/free" || cur.mtModel.endsWith(":free"))
          ? cur.mtModel
          : "openrouter/free",
    });
  }
  if (preset === "azure") {
    return setCloudAiRoutingPrefs({
      preset: "azure",
      asrProvider: "azure",
      asrModel: "azure-speech-f0-realtime-rest-v1",
      mtProvider: "auto",
      mtModel: "auto",
    });
  }
  return setCloudAiRoutingPrefs({ preset: "custom" });
}

export function inferPresetFromPrefs(prefs: CloudAiRoutingPrefs): CloudEnginePreset {
  if (prefs.asrProvider === "auto" && prefs.mtProvider === "auto") return "auto";
  if (prefs.asrProvider === "groq" && prefs.mtProvider === "groq") return "groq";
  if (prefs.asrProvider === "cloudflare" && prefs.mtProvider === "cloudflare") return "cloudflare";
  if (prefs.asrProvider === "qwen" && prefs.mtProvider === "auto") return "qwen";
  if (prefs.asrProvider === "gemini" && prefs.mtProvider === "gemini") return "gemini";
  if (prefs.asrProvider === "auto" && prefs.mtProvider === "openrouter") return "openrouter";
  if (prefs.asrProvider === "azure" && prefs.mtProvider === "auto") return "azure";
  return "custom";
}

export function formatProviderShortName(providerId: string | null | undefined): string {
  switch ((providerId || "").toLowerCase()) {
    case "groq":
    case "groq_speech_api":
      return "Groq";
    case "cloudflare":
    case "cloudflare_workers_ai":
      return "Cloudflare";
    case "gemini":
    case "google_gemini_free_consented":
      return "Google Gemini";
    case "openrouter":
    case "openrouter_free_text":
      return "OpenRouter Free";
    case "azure":
    case "azure_speech_f0":
      return "Azure Speech F0";
    case "qwen":
    case "alibaba_qwen_ap_se1":
    case "alibaba_qwen_singapore":
      return "Alibaba Qwen (SG)";
    case "sambanova":
    case "sambanova_preview_bench":
    case "sambanova_free_preview":
      return "SambaNova Preview";
    case "passthrough":
      return "No Translation Needed";
    case "local_whisper":
      return "Local Whisper";
    case "local_nllb":
      return "Local NLLB";
    default:
      return providerId || "Cloud AI";
  }
}

export function formatModelDisplayName(providerId: string | null | undefined, modelId: string | null | undefined): string {
  const m = (modelId || "").trim();
  const p = formatProviderShortName(providerId);
  if (!m || m === "auto") return p;
  if (m === "whisper-large-v3-turbo") return `${p} Whisper Large-v3 Turbo`;
  if (m === "whisper-large-v3") return `${p} Whisper Large-v3`;
  if (m === "@cf/openai/whisper-large-v3-turbo") return "Cloudflare Whisper Large-v3 Turbo";
  if (m === "@cf/openai/whisper") return "Cloudflare Whisper";
  if (m === "@cf/meta/llama-4-scout-17b-16e-instruct") return "Cloudflare Llama 4 Scout";
  if (m === "@cf/meta/llama-3.3-70b-instruct-fp8-fast") return "Cloudflare Llama 3.3 70B";
  if (m === "@cf/mistralai/mistral-small-3.1-24b-instruct") return "Cloudflare Mistral Small 3.1";
  if (m === "@cf/meta/m2m100-1.2b") return "Cloudflare M2M100";
  if (m === "openai/gpt-oss-120b") return "Groq GPT-OSS-120B";
  if (m === "qwen/qwen3.8-27b") return "Groq Qwen 3.8 27B";
  if (m === "llama-3.3-70b-versatile") return "Groq Llama 3.3 70B";
  if (m === "gemini-3.5-transcribe") return "Gemini 3.5 Transcribe";
  if (m === "gemini-3.5-flash-lite") return "Gemini 3.5 Flash-Lite";
  if (m === "gemini-2.5-flash-lite") return "Gemini 2.5 Flash-Lite";
  if (m === "openrouter/free") return "OpenRouter Free Router";
  if (m === "nvidia/nemotron-3.5-lightning:free") return "OpenRouter Nemotron 3.5 (:free)";
  if (m === "google/gemma-4-26b-a4b-it:free") return "OpenRouter Gemma 4 26B (:free)";
  if (m === "azure-speech-f0-realtime-rest-v1") return "Azure Speech F0";
  if (m === "qwen-audio-3.1-asr-flash") return "Qwen 3.1 Audio ASR Flash (SG)";
  if (m === "fun-asr-flash-2026-06-15") return "Alibaba Fun-ASR Flash (SG)";
  if (m === "gpt-oss-120b") return "SambaNova GPT-OSS-120B (Preview)";
  if (m === "gemma-4-31B-it") return "SambaNova Gemma 4 31B (Preview)";
  if (m === "passthrough") return "Passthrough";
  if (m.endsWith(":free")) return `OpenRouter ${m}`;
  return `${p} ${m}`;
}

export interface EffectiveCloudRouteSummary {
  asrProviderId: string;
  asrLabel: string;
  mtProviderId: string;
  mtLabel: string;
  requiresGeminiConsent: boolean;
  requiresOpenRouterConsent: boolean;
  isZeroDataRetention: boolean;
  audioLeavesDevice: boolean;
  privacyLine: string;
}

export function describeEffectiveCloudRouting(
  prefs: CloudAiRoutingPrefs,
  catalog: CloudProvidersCatalog | null | undefined,
  targetLanguage = "en",
): EffectiveCloudRouteSummary {
  const normTgt = (targetLanguage || "en").trim().toLowerCase().split("-")[0];
  const isBanglaTarget = normTgt === "bn";
  const groqConfigured = Boolean(catalog?.providers?.find((p) => p.id === "groq_speech_api")?.live_active ?? true);
  const autoAsrId = catalog?.auto_active_asr_provider || "groq_speech_api";
  const autoMtId =
    isBanglaTarget && groqConfigured
      ? "groq_speech_api"
      : catalog?.auto_active_mt_provider || "cloudflare_workers_ai";

  const asrProviderId =
    prefs.asrProvider === "auto"
      ? autoAsrId
      : prefs.asrProvider === "groq"
        ? "groq_speech_api"
        : prefs.asrProvider === "cloudflare"
          ? "cloudflare_workers_ai"
          : prefs.asrProvider === "qwen"
            ? "alibaba_qwen_ap_se1"
            : prefs.asrProvider === "gemini"
              ? "google_gemini_free_consented"
              : "azure_speech_f0";

  const asrModel =
    prefs.asrProvider === "auto"
      ? autoAsrId === "cloudflare_workers_ai"
        ? "@cf/openai/whisper-large-v3-turbo"
        : "whisper-large-v3-turbo"
      : prefs.asrModel !== "auto"
        ? prefs.asrModel
        : prefs.asrProvider === "groq"
          ? "whisper-large-v3-turbo"
          : prefs.asrProvider === "cloudflare"
            ? "@cf/openai/whisper-large-v3-turbo"
            : prefs.asrProvider === "qwen"
              ? "qwen-audio-3.1-asr-flash"
              : prefs.asrProvider === "gemini"
                ? "gemini-3.5-transcribe"
                : "azure-speech-f0-realtime-rest-v1";

  const mtProviderId =
    prefs.mtProvider === "auto"
      ? autoMtId
      : prefs.mtProvider === "groq"
        ? "groq_speech_api"
        : prefs.mtProvider === "cloudflare"
          ? "cloudflare_workers_ai"
          : prefs.mtProvider === "sambanova"
            ? "sambanova_preview_bench"
            : prefs.mtProvider === "gemini"
              ? "google_gemini_free_consented"
              : "openrouter_free_text";

  const mtModel =
    prefs.mtProvider === "auto"
      ? autoMtId === "groq_speech_api"
        ? (isBanglaTarget ? "qwen/qwen3.8-27b" : "openai/gpt-oss-120b")
        : (isBanglaTarget ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast" : "@cf/meta/llama-4-scout-17b-16e-instruct")
      : prefs.mtModel !== "auto"
        ? prefs.mtModel
        : prefs.mtProvider === "groq"
          ? (isBanglaTarget ? "qwen/qwen3.8-27b" : "openai/gpt-oss-120b")
          : prefs.mtProvider === "cloudflare"
            ? (isBanglaTarget ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast" : "@cf/meta/llama-4-scout-17b-16e-instruct")
            : prefs.mtProvider === "sambanova"
              ? "gpt-oss-120b"
              : prefs.mtProvider === "gemini"
                ? "gemini-3.5-flash-lite"
                : "openrouter/free";

  const requiresGeminiConsent = prefs.asrProvider === "gemini" || prefs.mtProvider === "gemini";
  const requiresOpenRouterConsent = prefs.mtProvider === "openrouter";
  const isZeroDataRetention = !requiresGeminiConsent && !requiresOpenRouterConsent;

  let privacyLine = "Original video stays local; compact audio chunks (<=60s) route to Zero-Data-Retention endpoints.";
  if (asrProviderId === "cloudflare_workers_ai" && mtProviderId === "cloudflare_workers_ai") {
    privacyLine = "Verified Zero Data Retention on Cloudflare Workers AI — audio is discarded immediately and never trained on.";
  } else if (requiresGeminiConsent) {
    privacyLine = "Google Gemini Free Tier selected: requires explicit consent (Google may review/use free-tier inputs outside EEA/UK).";
  } else if (requiresOpenRouterConsent) {
    privacyLine = "Audio stays on ZDR Groq/Cloudflare Whisper; OpenRouter receives subtitle text only (opt-in free community endpoints).";
  } else if (asrProviderId === "groq_speech_api") {
    privacyLine = "Original video stays local; Groq contractually does not train on API audio/text (ZDR via GroqConsole).";
  }

  return {
    asrProviderId,
    asrLabel: formatModelDisplayName(asrProviderId, asrModel),
    mtProviderId,
    mtLabel: formatModelDisplayName(mtProviderId, mtModel),
    requiresGeminiConsent,
    requiresOpenRouterConsent,
    isZeroDataRetention,
    audioLeavesDevice: true,
    privacyLine,
  };
}

export function getProviderUiStatus(
  snap: CloudProviderSnapshot | undefined,
): { label: string; tone: "active" | "available" | "optin" | "warn" | "err" | "muted" } {
  if (!snap) return { label: "Not configured", tone: "muted" };
  if (snap.status === "standby_unconfigured" || !snap.configured) {
    return { label: "Not configured", tone: "muted" };
  }
  if (snap.status === "quota_exhausted") {
    return { label: "Quota exhausted", tone: "err" };
  }
  if (snap.status === "cooldown") {
    return { label: "Temporarily unavailable", tone: "warn" };
  }
  if (snap.status === "opt_in_only") {
    return { label: "Opt-in required", tone: "optin" };
  }
  if (snap.live_active) {
    return { label: "Active", tone: "active" };
  }
  return { label: "Available", tone: "available" };
}

async function syncRoutingPrefsToCloudD1(prefs: CloudAiRoutingPrefs): Promise<void> {
  try {
    const guest = await ensureSignedGuestSession();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Bayan-Requested-With": "BayanStudio",
      "X-Bayan-Session": getCloudSessionId(),
    };
    if (guest.token) headers["X-Bayan-Guest-Token"] = guest.token;
    try {
      const authTok = localStorage.getItem("bayan_v7_auth_token");
      if (authTok && authTok.length >= 32) headers.Authorization = `Bearer ${authTok}`;
    } catch {
      /* ignore */
    }
    await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/preferences`, {
      method: "PUT",
      headers,
      credentials: "include",
      body: JSON.stringify({
        preferred_provider: prefs.preset,
        preferred_asr_provider: prefs.asrProvider,
        preferred_asr_model: prefs.asrModel,
        preferred_mt_provider: prefs.mtProvider,
        preferred_mt_model: prefs.mtModel,
        allow_fallback: prefs.allowFallback,
      }),
    });
  } catch {
    /* best-effort sync; localStorage remains primary */
  }
}

export interface SessionByokKeys {
  groqApiKey?: string;
  geminiApiKey?: string;
  azureSpeechKey?: string;
  azureSpeechRegion?: string;
  openRouterApiKey?: string;
  allowGeminiFreeConsent?: boolean;
  allowOpenRouterFreeConsent?: boolean;
}

/**
 * Optional Personal API Key Mode (BYOK):
 * Stored strictly in `window.sessionStorage` (cleared when the browser tab closes),
 * never written to localStorage/IndexedDB or saved/logged on Bayan Studio servers.
 */
export function getSessionByokKeys(): SessionByokKeys {
  try {
    const raw = window.sessionStorage.getItem(BYOK_SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SessionByokKeys;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function setSessionByokKeys(keys: SessionByokKeys): void {
  try {
    const cleaned: SessionByokKeys = {
      groqApiKey: keys.groqApiKey?.trim() || undefined,
      geminiApiKey: keys.geminiApiKey?.trim() || undefined,
      azureSpeechKey: keys.azureSpeechKey?.trim() || undefined,
      azureSpeechRegion: keys.azureSpeechRegion?.trim().toLowerCase().replace(/[^a-z0-9-]/g, "") || undefined,
      openRouterApiKey: keys.openRouterApiKey?.trim() || undefined,
      allowGeminiFreeConsent: Boolean(keys.allowGeminiFreeConsent),
      allowOpenRouterFreeConsent: Boolean(keys.allowOpenRouterFreeConsent),
    };
    window.sessionStorage.setItem(BYOK_SESSION_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    /* ignore storage restrictions */
  }
}

export function clearSessionByokKeys(): void {
  try {
    window.sessionStorage.removeItem(BYOK_SESSION_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function getActiveByokProviderNames(): string[] {
  const k = getSessionByokKeys();
  const names: string[] = [];
  if (k.groqApiKey) names.push("Groq");
  if (k.azureSpeechKey && k.azureSpeechRegion) names.push("Azure Speech");
  if (k.geminiApiKey && k.allowGeminiFreeConsent) names.push("Gemini");
  if (k.openRouterApiKey) names.push("OpenRouter");
  return names;
}

export function buildByokRequestHeaders(): Record<string, string> {
  const k = getSessionByokKeys();
  const headers: Record<string, string> = {};
  if (k.groqApiKey) headers["X-Bayan-BYOK-Groq"] = k.groqApiKey;
  if (k.geminiApiKey) headers["X-Bayan-BYOK-Gemini"] = k.geminiApiKey;
  if (k.azureSpeechKey && k.azureSpeechRegion) {
    headers["X-Bayan-BYOK-Azure-Key"] = k.azureSpeechKey;
    headers["X-Bayan-BYOK-Azure-Region"] = k.azureSpeechRegion;
  }
  if (k.openRouterApiKey) headers["X-Bayan-BYOK-OpenRouter"] = k.openRouterApiKey;
  if (k.allowGeminiFreeConsent) headers["X-Bayan-Gemini-Consent"] = "true";
  if (k.allowOpenRouterFreeConsent) headers["X-Bayan-OpenRouter-Consent"] = "true";
  return headers;
}

export type CloudUserStatus =
  | "cloud_ai_ready"
  | "cloud_ai_processing"
  | "alternative_provider_active"
  | "temporary_provider_unavailable"
  | "daily_free_capacity_exhausted"
  | "retry_later";

export interface CloudHealthInfo {
  status: "ok" | "quota_exhausted" | "unreachable";
  user_status?: CloudUserStatus;
  user_message?: string;
  version?: string;
  asr_provider?: string;
  asr_model?: string;
  translation_model?: string;
  turnstile_required?: boolean;
  infrastructure?: {
    frontend: string;
    backend: string;
    database: string;
    object_storage: string;
  };
  providers?: Array<{
    id: string;
    display_name: string;
    configured: boolean;
    live_active: boolean;
    status: string;
    zero_data_retention: boolean;
    requires_training_consent: boolean;
  }>;
  limits?: {
    max_chunk_bytes: number;
    max_chunk_duration_sec: number;
    max_job_duration_sec?: number;
    max_session_chunks_per_day: number;
  };
  quota?: {
    daily_neurons_used: number;
    daily_neuron_budget: number;
    daily_pct_used: number;
    groq_audio_sec_used?: number;
    groq_audio_sec_budget?: number;
    resets_at_utc: string;
  };
  privacy?: {
    video_uploaded: boolean;
    audio_only: boolean;
    retention: string;
  };
}

export interface CloudTranscriptCue {
  start_sec: number;
  end_sec: number;
  original_text: string;
  translated_text: string;
  words: WordTiming[];
}

export interface CloudFallbackEvent {
  stage: string;
  from_provider: string;
  to_provider: string;
  reason: string;
}

export interface CloudJobResult {
  provider: string;
  translationProvider: string | null;
  asrModel: string;
  translationModel: string | null;
  fallbackUsed: boolean;
  fallbackEvents: CloudFallbackEvent[];
  diagnosticId: string | null;
  userStatus: CloudUserStatus;
  routeReason: string;
  translationRouteReason?: string;
  partialTranslation: boolean;
  missingTranslationCount: number;
  translationError?: string | null;
  detectedLanguage: string;
  durationSec: number;
  chunkCount: number;
  cues: CloudTranscriptCue[];
  speechCoverage?: SpeechCoverageSummary;
  quota?: CloudHealthInfo["quota"];
}

export interface CloudChunkCheckpoint {
  chunkIndex: number;
  cues: CloudTranscriptCue[];
  detectedLanguage?: string;
  provider?: string;
  translationProvider?: string | null;
  asrModel?: string;
  translationModel?: string | null;
  partialTranslation?: boolean;
}

/**
 * Best-effort lightweight subtitle & style metadata sync to Cloudflare D1 Free.
 * Video and audio files are NEVER uploaded or stored in D1.
 */
export async function syncProjectMetadataToCloudD1(payload: {
  projectId: string;
  title: string;
  sourceLanguage: string;
  targetLanguage: string;
  durationSec: number;
  style: unknown;
  segments: Array<{ start_sec: number; end_sec: number; original_text: string; english_text: string }>;
}): Promise<boolean> {
  try {
    const guest = await ensureSignedGuestSession();
    const compactSegs = payload.segments.slice(0, 400).map((s) => ({
      start_sec: s.start_sec,
      end_sec: s.end_sec,
      original_text: s.original_text,
      translated_text: s.english_text,
    }));
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Bayan-Requested-With": "BayanStudio",
      "X-Bayan-Session": getCloudSessionId(),
    };
    if (guest.token) headers["X-Bayan-Guest-Token"] = guest.token;
    try {
      const authTok = localStorage.getItem("bayan_v7_auth_token");
      if (authTok && authTok.length >= 32) headers.Authorization = `Bearer ${authTok}`;
    } catch {
      /* ignore */
    }
    const resp = await fetch(
      `${DEFAULT_CLOUD_API_BASE}/v1/projects/${encodeURIComponent(payload.projectId)}`,
      {
        method: "PUT",
        headers,
        credentials: "include",
        body: JSON.stringify({
          title: payload.title,
          source_language: payload.sourceLanguage,
          target_language: payload.targetLanguage,
          duration_sec: payload.durationSec,
          caption_count: compactSegs.length,
          style: payload.style,
          segments: compactSegs,
        }),
      },
    );
    return resp.ok;
  } catch {
    return false;
  }
}

export class CloudQuotaError extends Error {
  code: string;
  resetsAtUtc?: string;
  retryAfterSec?: number;
  constructor(message: string, code: string, resetsAtUtc?: string, retryAfterSec?: number) {
    super(message);
    this.name = "CloudQuotaError";
    this.code = code;
    this.resetsAtUtc = resetsAtUtc;
    this.retryAfterSec = retryAfterSec;
  }
}

export function getCloudSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const fresh =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `bs_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`
        : `bs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(SESSION_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return `bs_ephemeral_${Date.now().toString(36)}`;
  }
}

export function hasCloudAiConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_STORAGE_KEY) === "granted";
  } catch {
    return false;
  }
}

export function setCloudAiConsent(granted: boolean): void {
  try {
    if (granted) localStorage.setItem(CONSENT_STORAGE_KEY, "granted");
    else localStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

let cachedHealth: { at: number; data: CloudHealthInfo } | null = null;
let cachedProviders: { at: number; data: CloudProvidersCatalog } | null = null;

export function getCachedCloudProvidersCatalog(): CloudProvidersCatalog | null {
  return cachedProviders?.data ?? null;
}

export async function fetchCloudProvidersCatalog(force = false): Promise<CloudProvidersCatalog | null> {
  if (!force && cachedProviders && Date.now() - cachedProviders.at < 30_000) {
    return cachedProviders.data;
  }
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/providers`, {
      method: "GET",
      signal: ctrl.signal,
    });
    if (!resp.ok) return cachedProviders?.data ?? null;
    const data = (await resp.json()) as CloudProvidersCatalog;
    cachedProviders = { at: Date.now(), data };
    return data;
  } catch {
    return cachedProviders?.data ?? null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchCloudGatewayHealth(force = false): Promise<CloudHealthInfo> {
  if (!force && cachedHealth && Date.now() - cachedHealth.at < 30_000) {
    return cachedHealth.data;
  }
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/health`, {
      method: "GET",
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      return { status: "unreachable" };
    }
    const data = (await resp.json()) as CloudHealthInfo;
    cachedHealth = { at: Date.now(), data };
    return data;
  } catch {
    return { status: "unreachable" };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Encodes a Float32Array slice into a compact 16-bit mono WAV Blob (16 kHz -> ~1.92 MB per 60s).
 * Keeps RAM allocation strictly bounded to one 60-second chunk at a time.
 */
function encodePcmSliceToWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let pos = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  return new Blob([buf], { type: "audio/wav" });
}

interface BrowserAudioChunk {
  index: number;
  blob: Blob;
  filename: string;
  offsetSec: number;
  durationSec: number;
}

/**
 * V9.0.0 VAD-Guided Overlapping Sub-30s Audio Extractor:
 * - Decodes source audio ONCE into a compact 16 kHz mono Float32Array (no double ArrayBuffer copy!).
 * - Runs fast adaptive RMS+ZCR Voice Activity Detection (<40 ms) to separate speech from silence.
 * - Plans overlapping sub-30s chunks (<= 28.5s, 2.0s overlap, snapped to natural pauses) so Whisper
 *   NEVER drops speech after its native 30.0-second encoder window (~33s truncation bug eliminated!).
 */
async function extractCompactBrowserChunks(
  file: Blob,
  filename: string,
  mediaKind: "video" | "audio",
  knownDurationSec: number | null,
  onProgress: (pct: number, msg: string) => void,
): Promise<{
  chunks: BrowserAudioChunk[];
  totalDurationSec: number;
  speechRegions: VadSpeechRegion[];
  pcm16k: Float32Array | null;
}> {
  const MAX_DIRECT_AUDIO_BYTES = 1_800_000;

  if (
    mediaKind === "audio" &&
    file.size <= MAX_DIRECT_AUDIO_BYTES &&
    knownDurationSec !== null &&
    knownDurationSec > 0 &&
    knownDurationSec <= 28.5
  ) {
    return {
      chunks: [
        {
          index: 0,
          blob: file,
          filename: filename || "audio.mp3",
          offsetSec: 0,
          durationSec: knownDurationSec,
        },
      ],
      totalDurationSec: knownDurationSec,
      speechRegions: [{ startSec: 0, endSec: knownDurationSec, avgRms: 0.05 }],
      pcm16k: null,
    };
  }

  // Guard mobile browsers from attempting to load huge (>180 MB) raw video files into AudioContext RAM
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null;
  if (isMobile && (devMem === null || devMem <= 4) && file.size > 160 * 1024 * 1024) {
    throw new Error(
      "This video is over 160 MB for mobile browser memory. Open it in the Bayan Studio Android app for native streaming audio extraction and hardware MP4 export.",
    );
  }

  onProgress(6, "Extracting 16 kHz mono audio & running Voice Activity Detection (VAD)…");
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 16000 });
  let decoded: AudioBuffer;
  try {
    const rawBuf = await file.arrayBuffer();
    decoded = await ctx.decodeAudioData(rawBuf);
  } finally {
    await ctx.close().catch(() => undefined);
  }

  const totalDur = decoded.duration;
  const targetSr = 16000;
  const numCh = decoded.numberOfChannels;
  const totalOutLen = Math.max(1, Math.round(totalDur * targetSr));
  const fullMono = new Float32Array(totalOutLen);
  const ratio = decoded.length / totalOutLen;
  const ch0 = decoded.getChannelData(0);
  const ch1 = numCh > 1 ? decoded.getChannelData(1) : null;
  for (let i = 0; i < totalOutLen; i++) {
    const sPos = i * ratio;
    const i0 = Math.min(decoded.length - 1, Math.floor(sPos));
    const i1 = Math.min(decoded.length - 1, i0 + 1);
    const frac = sPos - i0;
    let val = ch0[i0] * (1 - frac) + ch0[i1] * frac;
    if (ch1) val = 0.5 * (val + (ch1[i0] * (1 - frac) + ch1[i1] * frac));
    fullMono[i] = val;
  }

  const vad = detectSpeechRegions(fullMono, targetSr);
  const planned = planOverlappingVadChunks(totalDur, vad.speechRegions, 26, 28.5, 2.0);
  const chunks: BrowserAudioChunk[] = [];

  for (const plan of planned) {
    if (!plan.hasSpeech && planned.length > 1) continue;
    const sIdx = Math.max(0, Math.floor(plan.startSec * targetSr));
    const eIdx = Math.min(fullMono.length, Math.ceil(plan.endSec * targetSr));
    if (eIdx - sIdx < 1600) continue;
    const wavBlob = encodePcmSliceToWav(fullMono.subarray(sIdx, eIdx), targetSr);
    chunks.push({
      index: chunks.length,
      blob: wavBlob,
      filename: `chunk_${chunks.length}.wav`,
      offsetSec: plan.startSec,
      durationSec: Number(((eIdx - sIdx) / targetSr).toFixed(2)),
    });
  }

  if (!chunks.length) {
    chunks.push({
      index: 0,
      blob: encodePcmSliceToWav(fullMono, targetSr),
      filename: "chunk_0.wav",
      offsetSec: 0,
      durationSec: Number(totalDur.toFixed(2)),
    });
  }

  return { chunks, totalDurationSec: totalDur, speechRegions: vad.speechRegions, pcm16k: fullMono };
}

function parseWorkerError(status: number, bodyText: string): Error {
  try {
    const parsed = JSON.parse(bodyText) as {
      code?: string;
      message?: string;
      resets_at_utc?: string;
      retry_after_sec?: number;
    };
    if (status === 429 || parsed.code?.includes("QUOTA") || parsed.code === "RATE_LIMITED") {
      return new CloudQuotaError(
        parsed.message || "Daily free Cloud AI quota reached. Please retry after reset.",
        parsed.code || "QUOTA_EXHAUSTED",
        parsed.resets_at_utc,
        parsed.retry_after_sec,
      );
    }
    return new Error(parsed.message || `Cloud AI error (${status})`);
  } catch {
    if (status === 429) {
      return new CloudQuotaError("Free Cloud AI rate limit reached. Please retry shortly.", "RATE_LIMITED");
    }
    return new Error(`Cloud AI request failed (HTTP ${status})`);
  }
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function waitForOnlineOrBackoff(attempt: number, retryAfterSec?: number, isCancelled?: () => boolean): Promise<void> {
  const baseMs = retryAfterSec ? Math.min(12_000, Math.max(1000, retryAfterSec * 1000)) : Math.min(8000, 1200 * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * 450);
  const targetMs = baseMs + jitter;

  // If mobile dropped offline, wait briefly for browser online event before counting retry
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    await new Promise<void>((resolve) => {
      const done = () => {
        window.removeEventListener("online", done);
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, 12_000);
      window.addEventListener("online", done, { once: true });
    });
  }
  const step = 250;
  for (let waited = 0; waited < targetMs; waited += step) {
    if (isCancelled?.()) throw new Error("Job cancelled by user");
    await new Promise((r) => setTimeout(r, Math.min(step, targetMs - waited)));
  }
}

export async function runCloudAiPipeline(opts: {
  jobId: string;
  file?: Blob | null;
  nativeUri?: string | null;
  filename: string;
  mediaKind: "video" | "audio";
  knownDurationSec: number | null;
  sourceLanguage: string;
  targetLanguage: string;
  glossary: GlossaryEntry[];
  routingPrefs?: CloudAiRoutingPrefs;
  providersCatalog?: CloudProvidersCatalog | null;
  savedCheckpoints?: CloudChunkCheckpoint[];
  onChunkCompleted?: (ckpt: CloudChunkCheckpoint) => Promise<void> | void;
  onProgress: (status: string, pct: number, stageMsg: string) => void;
  isCancelled: () => boolean;
}): Promise<CloudJobResult> {
  const sessionId = getCloudSessionId();
  const endpointUrl = `${DEFAULT_CLOUD_API_BASE}/v1/transcribe-chunk`;
  const targetBase = (opts.targetLanguage || "en").trim().toLowerCase().split("-")[0];
  // Strictly send only glossary entries matching the requested target language so English rules never pollute Bangla
  const compactGlossary = opts.glossary
    .filter((g) => (g.target_lang || "en").trim().toLowerCase().split("-")[0] === targetBase)
    .slice(0, 25)
    .map((g) => ({
      source_term: g.source_term,
      target_term: g.target_term,
    }));
  const glossaryJson = compactGlossary.length ? JSON.stringify(compactGlossary) : "";

  const prefs = opts.routingPrefs ?? getCloudAiRoutingPrefs();
  const catalog = opts.providersCatalog ?? getCachedCloudProvidersCatalog();
  const planned = describeEffectiveCloudRouting(prefs, catalog, targetBase);
  const needsTranslation =
    opts.targetLanguage !== "none" &&
    (opts.sourceLanguage === "auto" || opts.sourceLanguage.slice(0, 2) !== opts.targetLanguage.slice(0, 2));

  const byokHeaders = buildByokRequestHeaders();
  const authToken = (() => {
    try {
      const t = localStorage.getItem("bayan_v7_auth_token");
      return t && t.length >= 32 ? t : null;
    } catch {
      return null;
    }
  })();
  let guestToken = getStoredGuestToken();
  if (!authToken) {
    const gs = await ensureSignedGuestSession();
    guestToken = gs.token;
  }
  const geminiConsentActive = prefs.geminiConsentGranted || byokHeaders["X-Bayan-Gemini-Consent"] === "true";
  const openRouterConsentActive = prefs.openRouterConsentGranted || byokHeaders["X-Bayan-OpenRouter-Consent"] === "true";

  const routingHeaders: Record<string, string> = {
    ...byokHeaders,
    "X-Bayan-Requested-With": "BayanStudio",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(!authToken && guestToken ? { "X-Bayan-Guest-Token": guestToken } : {}),
    "X-Bayan-Preferred-Asr": prefs.asrProvider,
    "X-Bayan-Preferred-Mt": prefs.mtProvider,
    "X-Bayan-Allow-Fallback": prefs.allowFallback ? "true" : "false",
  };
  if (prefs.asrModel && prefs.asrModel !== "auto") {
    routingHeaders["X-Bayan-Asr-Model"] = prefs.asrModel;
  }
  if (prefs.mtModel && prefs.mtModel !== "auto") {
    routingHeaders["X-Bayan-Mt-Model"] = prefs.mtModel;
  }
  if (geminiConsentActive) {
    routingHeaders["X-Bayan-Gemini-Consent"] = "true";
  }
  if (openRouterConsentActive) {
    routingHeaders["X-Bayan-OpenRouter-Consent"] = "true";
  }

  const buildChunkStageText = (chunkIdx: number, totalChunks: number): string => {
    const suffix = totalChunks > 1 ? ` (chunk ${chunkIdx + 1}/${totalChunks})` : "";
    if (needsTranslation) {
      return `Transcribing with ${planned.asrLabel} · Translating with ${planned.mtLabel}${suffix}…`;
    }
    return `Transcribing with ${planned.asrLabel}${suffix}…`;
  };

  const allCues: CloudTranscriptCue[] = [];
  const checkpointMap = new Map<number, CloudChunkCheckpoint>();
  for (const ck of opts.savedCheckpoints || []) {
    if (typeof ck.chunkIndex === "number" && Array.isArray(ck.cues) && !ck.partialTranslation) {
      checkpointMap.set(ck.chunkIndex, ck);
    }
  }
  let detectedLanguage = opts.sourceLanguage === "auto" ? "ar" : opts.sourceLanguage;
  let providerName = planned.asrProviderId;
  let translationProvider: string | null = needsTranslation ? planned.mtProviderId : "passthrough";
  let asrModel = prefs.asrModel !== "auto" ? prefs.asrModel : "@cf/openai/whisper-large-v3-turbo";
  let translationModel: string | null = null;
  let fallbackUsed = false;
  const fallbackEvents: CloudFallbackEvent[] = [];
  let diagnosticId: string | null = null;
  let partialTranslation = false;
  let missingTranslationCount = 0;
  let translationError: string | null = null;
  let userStatus: CloudUserStatus = "cloud_ai_ready";
  let routeReason = "";
  let translationRouteReason = "";
  let lastQuota: CloudHealthInfo["quota"] | undefined;
  let totalDurationSec = opts.knownDurationSec || 0;
  let chunkCount = 1;
  let vadSpeechRegions: VadSpeechRegion[] = [];
  let pcmForGapRecovery: Float32Array | null = null;
  let previousChunkContext = "";

  // ------------------------------------------------------------------
  // PATH A: NATIVE ANDROID STREAMING (MediaExtractor -> Native HTTPS Upload, 0 MB JS Heap!)
  // ------------------------------------------------------------------
  if (opts.nativeUri && isNativeAndroidMediaAvailable()) {
    opts.onProgress("extracting", 6, "Extracting audio natively on Android (zero RAM bloat)…");
    const extracted = await nativeExtractAudioChunks(opts.nativeUri, 60);
    totalDurationSec = extracted.totalDurationSec || totalDurationSec;
    chunkCount = Math.max(1, extracted.chunks.length);

    try {
      for (let i = 0; i < extracted.chunks.length; i++) {
        if (opts.isCancelled()) throw new Error("Job cancelled by user");
        const ch = extracted.chunks[i];
        const saved = checkpointMap.get(ch.index);
        if (saved) {
          if (i === 0 && saved.detectedLanguage) detectedLanguage = saved.detectedLanguage;
          if (saved.provider) providerName = saved.provider;
          if (saved.translationProvider !== undefined) translationProvider = saved.translationProvider;
          if (saved.asrModel) asrModel = saved.asrModel;
          if (saved.translationModel !== undefined) translationModel = saved.translationModel;
          allCues.push(...saved.cues);
          const donePct = 14 + Math.round(((i + 1) / extracted.chunks.length) * 78);
          opts.onProgress("transcribing", donePct, `Resumed completed chunk ${i + 1}/${extracted.chunks.length} from checkpoint…`);
          continue;
        }
        const basePct = 14 + Math.round((i / extracted.chunks.length) * 78);
        opts.onProgress("uploading", basePct, `Uploading chunk ${i + 1}/${extracted.chunks.length} · ${buildChunkStageText(i, extracted.chunks.length)}`);

        let resp: { statusCode: number; bodyText: string } | null = null;
        let lastErr: Error | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (opts.isCancelled()) throw new Error("Job cancelled by user");
          try {
            const r = await nativeUploadAudioChunk({
              filePath: ch.filePath,
              mimeType: ch.mimeType,
              endpointUrl,
              sessionId,
              jobId: opts.jobId,
              chunkIndex: ch.index,
              sourceLanguage: opts.sourceLanguage || "auto",
              targetLanguage: opts.targetLanguage || "en",
              offsetSec: ch.offsetSec,
              durationSec: ch.durationSec,
              glossaryJson,
              extraHeaders: routingHeaders,
            });
            if (r.statusCode >= 200 && r.statusCode < 300) {
              resp = r;
              lastErr = null;
              break;
            }
            const err = parseWorkerError(r.statusCode, r.bodyText);
            if ((r.statusCode >= 500 || r.statusCode === 408) && attempt < 2) {
              lastErr = err;
              await waitForOnlineOrBackoff(attempt, undefined, opts.isCancelled);
              continue;
            }
            throw err;
          } catch (e) {
            lastErr = e instanceof Error ? e : new Error(String(e));
            if (lastErr instanceof CloudQuotaError || attempt === 2) throw lastErr;
            await waitForOnlineOrBackoff(attempt, undefined, opts.isCancelled);
          }
        }
        if (!resp) throw lastErr || new Error("Cloud upload failed");

        const data = safeParseJson<{
          status?: "completed" | "partial_translation";
          diagnostic_id?: string;
          provider?: string;
          translation_provider?: string | null;
          asr_model?: string;
          translation_model?: string | null;
          fallback_used?: boolean;
          fallback_events?: CloudFallbackEvent[];
          user_status?: CloudUserStatus;
          route_reason?: string;
          translation_route_reason?: string;
          translation_coverage?: { total: number; translated: number; missing_ids: number[]; complete: boolean };
          translation_error?: string | null;
          detected_language?: string;
          segments?: CloudTranscriptCue[];
          quota?: CloudHealthInfo["quota"];
        }>(resp.bodyText);
        if (!data) throw new Error("Cloud AI returned an unexpected non-JSON response. Please retry.");
        if (i === 0 && data.detected_language) detectedLanguage = data.detected_language;
        if (data.diagnostic_id) diagnosticId = data.diagnostic_id;
        if (data.provider) providerName = data.provider;
        if (data.translation_provider !== undefined) translationProvider = data.translation_provider;
        if (data.asr_model) asrModel = data.asr_model;
        if (data.translation_model !== undefined) translationModel = data.translation_model;
        if (data.fallback_used) fallbackUsed = true;
        if (Array.isArray(data.fallback_events)) fallbackEvents.push(...data.fallback_events);
        if (data.user_status) userStatus = data.user_status;
        if (data.route_reason) routeReason = data.route_reason;
        if (data.translation_route_reason) translationRouteReason = data.translation_route_reason;
        if (data.quota) lastQuota = data.quota;
        const isPartial = data.status === "partial_translation" || data.translation_coverage?.complete === false;
        if (isPartial) {
          partialTranslation = true;
          missingTranslationCount += data.translation_coverage?.missing_ids?.length || 0;
          if (data.translation_error) translationError = data.translation_error;
        }
        const segs = Array.isArray(data.segments) ? data.segments : [];
        allCues.push(...segs);
        if (segs.length) {
          previousChunkContext = segs
            .slice(-2)
            .map((s) => `${s.original_text}${s.translated_text ? ` => ${s.translated_text}` : ""}`)
            .join(" | ")
            .slice(0, 420);
        }
        if (!isPartial && opts.onChunkCompleted) {
          await opts.onChunkCompleted({
            chunkIndex: ch.index,
            cues: segs,
            detectedLanguage: data.detected_language,
            provider: data.provider,
            translationProvider: data.translation_provider,
            asrModel: data.asr_model,
            translationModel: data.translation_model,
            partialTranslation: false,
          });
        }
        const donePct = 14 + Math.round(((i + 1) / extracted.chunks.length) * 78);
        const actualAsrLabel = formatModelDisplayName(providerName, asrModel);
        const actualMtLabel =
          translationProvider && translationProvider !== "passthrough"
            ? formatModelDisplayName(translationProvider, translationModel)
            : null;
        opts.onProgress(
          "validating_translation",
          donePct,
          actualMtLabel
            ? `${fallbackUsed ? "Failover · " : ""}Chunk ${i + 1}/${extracted.chunks.length}: ${actualAsrLabel} → ${actualMtLabel}`
            : `${fallbackUsed ? "Failover · " : ""}Chunk ${i + 1}/${extracted.chunks.length}: ${actualAsrLabel}`,
        );
      }
    } finally {
      await nativeCleanupTempFiles();
    }
  } else {
    // ------------------------------------------------------------------
    // PATH B: MOBILE WEB / PWA / DESKTOP BROWSER (Compact 16 kHz Mono WAV Chunks)
    // ------------------------------------------------------------------
    if (!opts.file) throw new Error("No media file available for transcription.");
    const extracted = await extractCompactBrowserChunks(
      opts.file,
      opts.filename,
      opts.mediaKind,
      opts.knownDurationSec,
      (pct, msg) => opts.onProgress("extracting", pct, msg),
    );
    totalDurationSec = extracted.totalDurationSec || totalDurationSec;
    chunkCount = Math.max(1, extracted.chunks.length);
    vadSpeechRegions = extracted.speechRegions;
    pcmForGapRecovery = extracted.pcm16k;

    for (let i = 0; i < extracted.chunks.length; i++) {
      if (opts.isCancelled()) throw new Error("Job cancelled by user");
      const ch = extracted.chunks[i];
      const saved = checkpointMap.get(ch.index);
      if (saved) {
        ch.blob = new Blob([]);
        if (i === 0 && saved.detectedLanguage) detectedLanguage = saved.detectedLanguage;
        if (saved.provider) providerName = saved.provider;
        if (saved.translationProvider !== undefined) translationProvider = saved.translationProvider;
        if (saved.asrModel) asrModel = saved.asrModel;
        if (saved.translationModel !== undefined) translationModel = saved.translationModel;
        allCues.push(...saved.cues);
        const donePct = 16 + Math.round(((i + 1) / extracted.chunks.length) * 76);
        opts.onProgress("transcribing", donePct, `Resumed completed chunk ${i + 1}/${extracted.chunks.length} from checkpoint…`);
        continue;
      }
      const basePct = 16 + Math.round((i / extracted.chunks.length) * 76);
      opts.onProgress("uploading", basePct, `Uploading chunk ${i + 1}/${extracted.chunks.length} · ${buildChunkStageText(i, extracted.chunks.length)}`);

      type CloudChunkResponseJson = {
        status?: "completed" | "partial_translation";
        diagnostic_id?: string;
        provider?: string;
        translation_provider?: string | null;
        asr_model?: string;
        translation_model?: string | null;
        fallback_used?: boolean;
        fallback_events?: CloudFallbackEvent[];
        user_status?: CloudUserStatus;
        route_reason?: string;
        translation_route_reason?: string;
        translation_coverage?: { total: number; translated: number; missing_ids: number[]; complete: boolean };
        translation_error?: string | null;
        detected_language?: string;
        segments?: CloudTranscriptCue[];
        quota?: CloudHealthInfo["quota"];
      };
      let data: CloudChunkResponseJson | null = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        if (opts.isCancelled()) throw new Error("Job cancelled by user");
        const form = new FormData();
        form.append("audio", ch.blob, ch.filename);
        form.append("source_language", opts.sourceLanguage || "auto");
        form.append("target_language", opts.targetLanguage || "en");
        form.append("offset_sec", String(ch.offsetSec));
        form.append("duration_sec", String(ch.durationSec));
        form.append("chunk_index", String(ch.index));
        form.append("job_id", opts.jobId);
        form.append("preferred_asr_provider", prefs.asrProvider);
        if (prefs.asrModel && prefs.asrModel !== "auto") {
          form.append("asr_model", prefs.asrModel);
          if (prefs.asrModel === "whisper-large-v3" || prefs.asrModel === "whisper-large-v3-turbo") {
            form.append("groq_model", prefs.asrModel);
          }
        }
        form.append("preferred_translation_provider", prefs.mtProvider);
        if (prefs.mtModel && prefs.mtModel !== "auto") {
          form.append("translation_model", prefs.mtModel);
        }
        form.append("allow_fallback", prefs.allowFallback ? "true" : "false");
        if (glossaryJson) form.append("glossary_json", glossaryJson);
        if (previousChunkContext) form.append("previous_context", previousChunkContext);
        if (geminiConsentActive) {
          form.append("allow_gemini_free_tier_consent", "true");
        }
        if (openRouterConsentActive) {
          form.append("allow_openrouter_free_consent", "true");
        }

        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 75_000);
        const cancelWatcher = window.setInterval(() => {
          if (opts.isCancelled()) ctrl.abort();
        }, 250);
        try {
          const resp = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "X-Bayan-Session": sessionId,
              "X-Bayan-Job-Id": opts.jobId,
              "X-Bayan-Chunk-Index": String(ch.index),
              ...routingHeaders,
            },
            credentials: "include",
            body: form,
            signal: ctrl.signal,
          });
          const bodyText = await resp.text();
          if (resp.ok) {
            const parsed = safeParseJson<CloudChunkResponseJson>(bodyText);
            if (!parsed) throw new Error("Cloud AI returned malformed response. Please retry.");
            data = parsed;
            break;
          }
          const err = parseWorkerError(resp.status, bodyText);
          const retryAfterHdr = Number(resp.headers.get("Retry-After") || "0") || undefined;
          if ((resp.status >= 500 || resp.status === 408) && attempt < 2) {
            await waitForOnlineOrBackoff(attempt, retryAfterHdr, opts.isCancelled);
            continue;
          }
          throw err;
        } catch (e) {
          if (opts.isCancelled()) throw new Error("Job cancelled by user");
          if (e instanceof CloudQuotaError || attempt === 2) throw e;
          await waitForOnlineOrBackoff(attempt, undefined, opts.isCancelled);
        } finally {
          window.clearTimeout(timer);
          window.clearInterval(cancelWatcher);
        }
      }

      // Immediately release chunk WAV memory after upload finishes to keep RAM flat on 4 GB mobile devices
      ch.blob = new Blob([]);

      if (data) {
        if (i === 0 && data.detected_language) detectedLanguage = data.detected_language;
        if (data.diagnostic_id) diagnosticId = data.diagnostic_id;
        if (data.provider) providerName = data.provider;
        if (data.translation_provider !== undefined) translationProvider = data.translation_provider;
        if (data.asr_model) asrModel = data.asr_model;
        if (data.translation_model !== undefined) translationModel = data.translation_model;
        if (data.fallback_used) fallbackUsed = true;
        if (Array.isArray(data.fallback_events)) fallbackEvents.push(...data.fallback_events);
        if (data.user_status) userStatus = data.user_status;
        if (data.route_reason) routeReason = data.route_reason;
        if (data.translation_route_reason) translationRouteReason = data.translation_route_reason;
        if (data.quota) lastQuota = data.quota;
        const isPartial = data.status === "partial_translation" || data.translation_coverage?.complete === false;
        if (isPartial) {
          partialTranslation = true;
          missingTranslationCount += data.translation_coverage?.missing_ids?.length || 0;
          if (data.translation_error) translationError = data.translation_error;
        }
        const segs = Array.isArray(data.segments) ? data.segments : [];
        allCues.push(...segs);
        if (segs.length) {
          previousChunkContext = segs
            .slice(-2)
            .map((s) => `${s.original_text}${s.translated_text ? ` => ${s.translated_text}` : ""}`)
            .join(" | ")
            .slice(0, 420);
        }
        if (!isPartial && opts.onChunkCompleted) {
          await opts.onChunkCompleted({
            chunkIndex: ch.index,
            cues: segs,
            detectedLanguage: data.detected_language,
            provider: data.provider,
            translationProvider: data.translation_provider,
            asrModel: data.asr_model,
            translationModel: data.translation_model,
            partialTranslation: false,
          });
        }
        const donePct = 16 + Math.round(((i + 1) / extracted.chunks.length) * 76);
        const actualAsrLabel = formatModelDisplayName(providerName, asrModel);
        const actualMtLabel =
          translationProvider && translationProvider !== "passthrough"
            ? formatModelDisplayName(translationProvider, translationModel)
            : null;
        opts.onProgress(
          "validating_translation",
          donePct,
          actualMtLabel
            ? `${fallbackUsed ? "Failover · " : ""}Chunk ${i + 1}/${extracted.chunks.length}: ${actualAsrLabel} → ${actualMtLabel}`
            : `${fallbackUsed ? "Failover · " : ""}Chunk ${i + 1}/${extracted.chunks.length}: ${actualAsrLabel}`,
        );
      }
    }
  }

  // V9.0.0 Step 4: Overlap Seam Deduplication + Speech-Coverage Verification & Automatic Missing-Region Recovery
  let dedupedCues = deduplicateOverlapCues(allCues);
  let recoveredGapCount = 0;
  let initialMissingGapCount = 0;

  if (vadSpeechRegions.length > 0 && pcmForGapRecovery && !opts.isCancelled()) {
    const missingGaps = findMissingSpeechGaps(vadSpeechRegions, dedupedCues, 2.5);
    initialMissingGapCount = missingGaps.length;

    if (missingGaps.length > 0) {
      opts.onProgress("transcribing", 91, `Detected ${missingGaps.length} uncaptioned spoken region(s) — running automatic gap recovery…`);
      for (let gi = 0; gi < Math.min(4, missingGaps.length); gi++) {
        if (opts.isCancelled()) break;
        const gap = missingGaps[gi];
        const padStart = Math.max(0, Number((gap.startSec - 0.8).toFixed(2)));
        const padEnd = Math.min(totalDurationSec, Number((gap.endSec + 0.8).toFixed(2)));
        const sIdx = Math.floor(padStart * 16000);
        const eIdx = Math.min(pcmForGapRecovery.length, Math.ceil(padEnd * 16000));
        if (eIdx - sIdx < 3200) continue;

        try {
          const gapWav = encodePcmSliceToWav(pcmForGapRecovery.subarray(sIdx, eIdx), 16000);
          const form = new FormData();
          form.append("audio", gapWav, `gap_${gi}.wav`);
          form.append("source_language", detectedLanguage || opts.sourceLanguage || "auto");
          form.append("target_language", opts.targetLanguage || "en");
          form.append("offset_sec", String(padStart));
          form.append("duration_sec", String(Number(((eIdx - sIdx) / 16000).toFixed(2))));
          form.append("chunk_index", String(900 + gi));
          form.append("job_id", `${opts.jobId}_gap`);
          form.append("preferred_asr_provider", "auto");
          form.append("preferred_translation_provider", prefs.mtProvider);
          form.append("allow_fallback", "true");
          form.append("gap_recovery", "true");
          if (glossaryJson) form.append("glossary_json", glossaryJson);
          if (previousChunkContext) form.append("previous_context", previousChunkContext);

          const resp = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "X-Bayan-Session": sessionId,
              "X-Bayan-Job-Id": `${opts.jobId}_gap`,
              "X-Bayan-Chunk-Index": String(900 + gi),
              ...routingHeaders,
            },
            credentials: "include",
            body: form,
          });
          if (resp.ok) {
            const gData = safeParseJson<{ segments?: CloudTranscriptCue[] }>(await resp.text());
            if (gData?.segments?.length) {
              dedupedCues = deduplicateOverlapCues([...dedupedCues, ...gData.segments]);
              recoveredGapCount++;
            }
          }
        } catch {
          /* keep primary cues untouched if gap retry fails transiently */
        }
      }
    }
    pcmForGapRecovery = null;
  }

  const speechCoverage = vadSpeechRegions.length
    ? computeSpeechCoverageSummary(totalDurationSec, vadSpeechRegions, dedupedCues, initialMissingGapCount, recoveredGapCount)
    : undefined;

  // Never fabricate words for genuinely unintelligible remaining spoken spans; flag transparently for human review
  if (speechCoverage && speechCoverage.unresolvedGaps.length > 0) {
    for (const ug of speechCoverage.unresolvedGaps.slice(0, 4)) {
      dedupedCues.push({
        start_sec: ug.startSec,
        end_sec: ug.endSec,
        original_text: "[Unverified speech — review audio]",
        translated_text: "",
        words: [],
      });
    }
    dedupedCues.sort((a, b) => a.start_sec - b.start_sec);
  }

  const finalAsrLabel = formatModelDisplayName(providerName, asrModel);
  const finalMtLabel =
    translationProvider && translationProvider !== "passthrough"
      ? formatModelDisplayName(translationProvider, translationModel)
      : null;
  opts.onProgress(
    "validating_translation",
    95,
    partialTranslation
      ? `Saved transcript with ${missingTranslationCount} missing translation(s) ready for targeted retry…`
      : speechCoverage && recoveredGapCount > 0
        ? `Recovered ${recoveredGapCount} missed spoken region(s) · ${speechCoverage.coveragePct}% speech coverage verified`
        : finalMtLabel
          ? `Finalizing verified captions (${finalAsrLabel} → ${finalMtLabel})…`
          : `Finalizing verified captions (${finalAsrLabel})…`,
  );

  return {
    provider: providerName,
    translationProvider,
    asrModel,
    translationModel,
    fallbackUsed,
    fallbackEvents,
    diagnosticId,
    userStatus,
    routeReason,
    translationRouteReason,
    partialTranslation,
    missingTranslationCount,
    translationError,
    detectedLanguage,
    durationSec: totalDurationSec,
    chunkCount,
    cues: dedupedCues,
    speechCoverage,
    quota: lastQuota,
  };
}

/**
 * Re-translate selected caption segments via `/v1/translate-segments` in safe batches (<= 24 cues)
 * without re-uploading audio, without truncating past 120 cues, and NEVER silently falling back to source text.
 */
export async function retranslateSegmentsCloud(opts: {
  sourceLanguage: string;
  targetLanguage: string;
  segments: Array<{ id: number; text: string }>;
  glossary: GlossaryEntry[];
  routingPrefs?: CloudAiRoutingPrefs;
}): Promise<{
  provider: string;
  translationModel: string;
  routeReason: string;
  translations: Map<number, string>;
  missingIds: number[];
  complete: boolean;
  fallbackUsed: boolean;
  fallbackEvents: CloudFallbackEvent[];
  diagnosticId: string | null;
}> {
  const prefs = opts.routingPrefs ?? getCloudAiRoutingPrefs();
  const byokHeaders = buildByokRequestHeaders();
  const geminiConsentActive = prefs.geminiConsentGranted || byokHeaders["X-Bayan-Gemini-Consent"] === "true";
  const openRouterConsentActive = prefs.openRouterConsentGranted || byokHeaders["X-Bayan-OpenRouter-Consent"] === "true";
  const targetBase = (opts.targetLanguage || "en").trim().toLowerCase().split("-")[0];
  const compactGlossary = opts.glossary
    .filter((g) => (g.target_lang || "en").trim().toLowerCase().split("-")[0] === targetBase)
    .slice(0, 25)
    .map((g) => ({
      source_term: g.source_term,
      target_term: g.target_term,
    }));

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Bayan-Requested-With": "BayanStudio",
    "X-Bayan-Session": getCloudSessionId(),
    ...byokHeaders,
  };
  let hasAuth = false;
  try {
    const t = localStorage.getItem("bayan_v7_auth_token");
    if (t && t.length >= 32) {
      headers.Authorization = `Bearer ${t}`;
      hasAuth = true;
    }
  } catch {
    /* ignore */
  }
  if (!hasAuth) {
    const gs = await ensureSignedGuestSession();
    if (gs.token) headers["X-Bayan-Guest-Token"] = gs.token;
  }
  if (geminiConsentActive) headers["X-Bayan-Gemini-Consent"] = "true";
  if (openRouterConsentActive) headers["X-Bayan-OpenRouter-Consent"] = "true";

  const map = new Map<number, string>();
  const missingIds: number[] = [];
  const fallbackEvents: CloudFallbackEvent[] = [];
  let provider = "cloudflare_workers_ai";
  let translationModel = "";
  let routeReason = "";
  let fallbackUsed = false;
  let diagnosticId: string | null = null;

  // Batch <= 24 cues per request so long videos NEVER silently lose segments past 120!
  const BATCH = 24;
  for (let i = 0; i < opts.segments.length; i += BATCH) {
    const batch = opts.segments.slice(i, i + BATCH);
    const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/translate-segments`, {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({
        source_language: opts.sourceLanguage || "ar",
        target_language: opts.targetLanguage || "en",
        segments: batch,
        glossary: compactGlossary,
        preferred_provider: prefs.mtProvider,
        translation_model: prefs.mtModel !== "auto" ? prefs.mtModel : undefined,
        allow_fallback: prefs.allowFallback,
        allow_gemini_free_tier_consent: geminiConsentActive,
        allow_openrouter_free_consent: openRouterConsentActive,
      }),
    });
    const text = await resp.text();
    if (!resp.ok) throw parseWorkerError(resp.status, text);

    const data = safeParseJson<{
      diagnostic_id?: string;
      provider?: string;
      translation_model?: string;
      route_reason?: string;
      fallback_used?: boolean;
      fallback_events?: CloudFallbackEvent[];
      missing_ids?: number[];
      translations?: Array<{ id: number; translated_text: string; missing?: boolean }>;
    }>(text);
    if (!data) throw new Error("Translation server returned invalid JSON.");
    if (data.provider) provider = data.provider;
    if (data.translation_model) translationModel = data.translation_model;
    if (data.route_reason) routeReason = data.route_reason;
    if (data.fallback_used) fallbackUsed = true;
    if (data.diagnostic_id) diagnosticId = data.diagnostic_id;
    if (Array.isArray(data.fallback_events)) fallbackEvents.push(...data.fallback_events);

    for (const item of data.translations || []) {
      if (typeof item.id === "number" && typeof item.translated_text === "string" && item.translated_text.trim() && !item.missing) {
        map.set(item.id, item.translated_text.trim());
      } else if (typeof item.id === "number") {
        missingIds.push(item.id);
      }
    }
    for (const srcItem of batch) {
      if (!map.has(srcItem.id) && !missingIds.includes(srcItem.id)) {
        missingIds.push(srcItem.id);
      }
    }
  }

  return {
    provider,
    translationModel,
    routeReason,
    translations: map,
    missingIds,
    complete: missingIds.length === 0,
    fallbackUsed,
    fallbackEvents,
    diagnosticId,
  };
}

/**
 * V9.0.0 — Natural-Language AI Caption Style Generator (POST /v1/generate-style).
 * Strictly generates visual CaptionStyle properties ONLY; never touches transcript text or timestamps.
 * Falls back cleanly to deterministic local style synthesis if offline or unreachable.
 */
export async function generateAiCaptionStyleCloud(
  prompt: string,
  currentStyle?: Partial<import("../types").CaptionStyle>,
): Promise<{
  provider: string;
  model: string;
  styleName: string;
  rationale: string;
  style: Partial<import("../types").CaptionStyle>;
}> {
  const cleanPrompt = prompt.trim().slice(0, 420);
  if (!cleanPrompt) throw new Error("Describe the caption style you want first.");

  const localFallback = (): {
    provider: string;
    model: string;
    styleName: string;
    rationale: string;
    style: Partial<import("../types").CaptionStyle>;
  } => {
    const p = cleanPrompt.toLowerCase();
    const isGold = /gold|islamic|lecture|scholar|arabic|warm|majlis|quran|fiqh/.test(p);
    const isViral = /tiktok|reel|short|viral|karaoke|pop|bold|bounce|energetic/.test(p);
    const isMinimal = /minimal|clean|simple|subtle|floating|transparent|no box/.test(p);
    const isCinema = /cinema|film|movie|editorial|documentary|serif/.test(p);
    const isBangla = /bangla|bengali|বাংলা/.test(p);

    if (isGold) {
      return {
        provider: "local_style_engine",
        model: "bayan-style-synthesizer-v9",
        styleName: "Scholarly Warm Gold",
        rationale: "Warm champagne-gold gradient over deep charcoal framing with generous safe area.",
        style: {
          font_family: isBangla ? "Noto Sans Bengali" : /arabic|naskh|rtl/.test(p) ? "Noto Naskh Arabic" : "Georgia",
          font_size: 40,
          font_weight: "600",
          text_color: "#FBF7EE",
          text_gradient_enabled: true,
          text_gradient_start: "#FFFFFF",
          text_gradient_end: "#E8C778",
          text_gradient_angle: 90,
          highlight_color: "#E8C778",
          word_pill_color: "",
          bg_enabled: !isMinimal,
          bg_color: "#141311",
          bg_opacity: isMinimal ? 0 : 74,
          bg_padding_x: 18,
          bg_padding_y: 8,
          bg_border_radius: 12,
          outline_color: "#000000",
          outline_width: 1.4,
          shadow_depth: 1.8,
          alignment: "bottom",
          position_y_pct: 88,
          safe_area_pct: 7,
          animation: /pop/.test(p) ? "pop" : "fade",
          active_word_highlight: /karaoke|word/.test(p),
        },
      };
    }
    if (isViral) {
      return {
        provider: "local_style_engine",
        model: "bayan-style-synthesizer-v9",
        styleName: "Creator Karaoke Pop",
        rationale: "High-impact vertical social typography with active-word emphasis pill and energetic motion.",
        style: {
          font_family: isBangla ? "Noto Sans Bengali" : "Plus Jakarta Sans",
          font_size: 48,
          font_weight: "800",
          text_color: "#FFFFFF",
          text_gradient_enabled: /gradient/.test(p),
          text_gradient_start: "#FFFFFF",
          text_gradient_end: "#FDE047",
          text_gradient_angle: 135,
          highlight_color: "#FACC15",
          word_pill_color: /pill|vermilion|red|orange/.test(p) ? "#EC6A45" : "",
          bg_enabled: /pill|box|background/.test(p),
          bg_color: "#161513",
          bg_opacity: /pill|box|background/.test(p) ? 74 : 0,
          bg_padding_x: 16,
          bg_padding_y: 8,
          bg_border_radius: 14,
          outline_color: "#000000",
          outline_width: 3.4,
          shadow_depth: 2.2,
          alignment: "bottom",
          position_y_pct: 78,
          safe_area_pct: 6,
          animation: /bounce/.test(p) ? "bounce" : /karaoke/.test(p) ? "karaoke" : "pop",
          active_word_highlight: true,
        },
      };
    }
    if (isCinema) {
      return {
        provider: "local_style_engine",
        model: "bayan-style-synthesizer-v9",
        styleName: "Editorial Cinema",
        rationale: "Refined warm ivory serif with subtle film drop shadow and wide safe-area breathing room.",
        style: {
          font_family: isBangla ? "Noto Sans Bengali" : "Instrument Serif",
          font_size: 40,
          font_weight: "normal",
          text_color: "#F7F3E9",
          text_gradient_enabled: false,
          highlight_color: "#E6B85C",
          word_pill_color: "",
          bg_enabled: false,
          bg_opacity: 0,
          outline_color: "#0A0A09",
          outline_width: 1.8,
          shadow_depth: 2.6,
          alignment: "bottom",
          position_y_pct: 90,
          safe_area_pct: 8,
          letter_spacing: 0.4,
          animation: "fade",
          active_word_highlight: false,
        },
      };
    }
    return {
      provider: "local_style_engine",
      model: "bayan-style-synthesizer-v9",
      styleName: isMinimal ? "Minimalist Clean" : "Studio Balanced",
      rationale: "Crisp high-legibility subtitle geometry tuned for instant preview and fast MP4 export.",
      style: {
        font_family: isBangla ? "Noto Sans Bengali" : "Plus Jakarta Sans",
        font_size: 42,
        font_weight: "700",
        text_color: "#FFFFFF",
        text_gradient_enabled: false,
        highlight_color: "#FACC15",
        word_pill_color: "",
        bg_enabled: !isMinimal,
        bg_color: "#141416",
        bg_opacity: isMinimal ? 0 : 66,
        bg_padding_x: 16,
        bg_padding_y: 8,
        bg_border_radius: 10,
        outline_color: "#000000",
        outline_width: isMinimal ? 2.2 : 1.2,
        shadow_depth: 1.6,
        alignment: "bottom",
        position_y_pct: 87,
        safe_area_pct: 6,
        animation: /slide/.test(p) ? "slide" : "fade",
        active_word_highlight: /highlight|karaoke/.test(p),
      },
    };
  };

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Bayan-Requested-With": "BayanStudio",
      "X-Bayan-Session": getCloudSessionId(),
    };
    let hasAuth = false;
    try {
      const t = localStorage.getItem("bayan_v7_auth_token");
      if (t && t.length >= 32) {
        headers.Authorization = `Bearer ${t}`;
        hasAuth = true;
      }
    } catch {
      /* ignore */
    }
    if (!hasAuth) {
      const gs = await ensureSignedGuestSession();
      if (gs.token) headers["X-Bayan-Guest-Token"] = gs.token;
    }

    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 14_000);
    try {
      const resp = await fetch(`${DEFAULT_CLOUD_API_BASE}/v1/generate-style`, {
        method: "POST",
        headers,
        credentials: "include",
        signal: ctrl.signal,
        body: JSON.stringify({
          prompt: cleanPrompt,
          current_style: currentStyle || undefined,
        }),
      });
      if (!resp.ok) return localFallback();
      const data = safeParseJson<{
        provider?: string;
        model?: string;
        style_name?: string;
        rationale?: string;
        style?: Partial<import("../types").CaptionStyle>;
      }>(await resp.text());
      if (!data?.style || typeof data.style !== "object") return localFallback();
      return {
        provider: data.provider || "cloud_ai",
        model: data.model || "style-generator-v9",
        styleName: data.style_name || "AI Generated Style",
        rationale: data.rationale || "Generated from your style description without modifying caption text.",
        style: data.style,
      };
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return localFallback();
  }
}
