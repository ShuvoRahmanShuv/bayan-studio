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
import type { GlossaryEntry, WordTiming } from "../types";
import {
  isNativeAndroidMediaAvailable,
  nativeCleanupTempFiles,
  nativeExtractAudioChunks,
  nativeUploadAudioChunk,
} from "./nativeAndroidBridge";

export const DEFAULT_CLOUD_API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CLOUD_API_URL ||
  "https://bayan-studio-api.bayan-studio.workers.dev";

const SESSION_STORAGE_KEY = "bayan_cloud_session_id_v1";
const CONSENT_STORAGE_KEY = "bayan_cloud_ai_consent_v1";
const BYOK_SESSION_STORAGE_KEY = "bayan_byok_session_v1";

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

export interface CloudJobResult {
  provider: string;
  asrModel: string;
  translationModel: string | null;
  fallbackUsed: boolean;
  userStatus: CloudUserStatus;
  routeReason: string;
  detectedLanguage: string;
  durationSec: number;
  chunkCount: number;
  cues: CloudTranscriptCue[];
  quota?: CloudHealthInfo["quota"];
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
    const compactSegs = payload.segments.slice(0, 400).map((s) => ({
      start_sec: s.start_sec,
      end_sec: s.end_sec,
      original_text: s.original_text,
      translated_text: s.english_text,
    }));
    const resp = await fetch(
      `${DEFAULT_CLOUD_API_BASE}/v1/projects/${encodeURIComponent(payload.projectId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Bayan-Session": getCloudSessionId(),
        },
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
 * Low-RAM browser audio extraction for Cloud AI:
 * - Small audio files (<= 3.6 MB) upload directly with ZERO Web Audio decode!
 * - Video / larger audio files decode ONCE (no arrBuf.slice(0) double copy!),
 *   immediately downmix to 16 kHz mono 16-bit WAV chunks (60s = 1.92 MB each),
 *   and release the source AudioBuffer right away.
 */
async function extractCompactBrowserChunks(
  file: Blob,
  filename: string,
  mediaKind: "video" | "audio",
  knownDurationSec: number | null,
  onProgress: (pct: number, msg: string) => void,
): Promise<{ chunks: BrowserAudioChunk[]; totalDurationSec: number }> {
  const CHUNK_SEC = 60;
  const MAX_DIRECT_AUDIO_BYTES = 3_600_000;

  if (
    mediaKind === "audio" &&
    file.size <= MAX_DIRECT_AUDIO_BYTES &&
    (!knownDurationSec || knownDurationSec <= 90)
  ) {
    return {
      chunks: [
        {
          index: 0,
          blob: file,
          filename: filename || "audio.mp3",
          offsetSec: 0,
          durationSec: knownDurationSec || Math.max(5, Math.round(file.size / 16000)),
        },
      ],
      totalDurationSec: knownDurationSec || 10,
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

  onProgress(8, "Extracting lightweight 16 kHz mono audio track…");
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 16000 });
  let decoded: AudioBuffer;
  try {
    // Pass ArrayBuffer directly without .slice(0) so RAM never doubles!
    const rawBuf = await file.arrayBuffer();
    decoded = await ctx.decodeAudioData(rawBuf);
  } finally {
    await ctx.close().catch(() => undefined);
  }

  const totalDur = decoded.duration;
  const srcSr = decoded.sampleRate;
  const targetSr = 16000;
  const numCh = decoded.numberOfChannels;

  // Downmix & resample chunk-by-chunk directly into compact 60s mono WAV blobs (<= 1.92 MB each)
  const chunks: BrowserAudioChunk[] = [];
  const totalChunks = Math.max(1, Math.ceil(totalDur / CHUNK_SEC));

  for (let idx = 0; idx < totalChunks; idx++) {
    const startSec = idx * CHUNK_SEC;
    const chunkDur = Math.min(CHUNK_SEC, totalDur - startSec);
    if (chunkDur < 0.25) break;

    const srcStart = Math.floor(startSec * srcSr);
    const srcEnd = Math.min(decoded.length, Math.ceil((startSec + chunkDur) * srcSr));
    const outLen = Math.max(1, Math.round(chunkDur * targetSr));
    const mono = new Float32Array(outLen);
    const ratio = (srcEnd - srcStart) / outLen;

    const ch0 = decoded.getChannelData(0);
    const ch1 = numCh > 1 ? decoded.getChannelData(1) : null;

    for (let i = 0; i < outLen; i++) {
      const sPos = srcStart + i * ratio;
      const i0 = Math.min(srcEnd - 1, Math.floor(sPos));
      const i1 = Math.min(srcEnd - 1, i0 + 1);
      const frac = sPos - i0;
      let val = ch0[i0] * (1 - frac) + ch0[i1] * frac;
      if (ch1) {
        val = 0.5 * (val + (ch1[i0] * (1 - frac) + ch1[i1] * frac));
      }
      mono[i] = val;
    }

    const wavBlob = encodePcmSliceToWav(mono, targetSr);
    chunks.push({
      index: idx,
      blob: wavBlob,
      filename: `chunk_${idx}.wav`,
      offsetSec: startSec,
      durationSec: Number(chunkDur.toFixed(2)),
    });
  }

  return { chunks, totalDurationSec: totalDur };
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
  onProgress: (status: string, pct: number, stageMsg: string) => void;
  isCancelled: () => boolean;
}): Promise<CloudJobResult> {
  const sessionId = getCloudSessionId();
  const endpointUrl = `${DEFAULT_CLOUD_API_BASE}/v1/transcribe-chunk`;
  const compactGlossary = opts.glossary.slice(0, 25).map((g) => ({
    source_term: g.source_term,
    target_term: g.target_term,
  }));
  const glossaryJson = compactGlossary.length ? JSON.stringify(compactGlossary) : "";

  const allCues: CloudTranscriptCue[] = [];
  let detectedLanguage = opts.sourceLanguage === "auto" ? "ar" : opts.sourceLanguage;
  let providerName = "cloudflare_workers_ai";
  let asrModel = "@cf/openai/whisper-large-v3-turbo";
  let translationModel: string | null = null;
  let fallbackUsed = false;
  let userStatus: CloudUserStatus = "cloud_ai_ready";
  let routeReason = "";
  let lastQuota: CloudHealthInfo["quota"] | undefined;
  let totalDurationSec = opts.knownDurationSec || 0;
  let chunkCount = 1;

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
        const basePct = 14 + Math.round((i / extracted.chunks.length) * 78);
        opts.onProgress(
          "transcribing",
          basePct,
          `Uploading & transcribing audio chunk ${i + 1}/${extracted.chunks.length} via Cloud AI…`,
        );

        let resp: { statusCode: number; bodyText: string } | null = null;
        let lastErr: Error | null = null;
        for (let attempt = 0; attempt < 2; attempt++) {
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
              extraHeaders: buildByokRequestHeaders(),
            });
            if (r.statusCode >= 200 && r.statusCode < 300) {
              resp = r;
              lastErr = null;
              break;
            }
            const err = parseWorkerError(r.statusCode, r.bodyText);
            if (r.statusCode >= 500 && attempt === 0) {
              lastErr = err;
              await new Promise((res) => setTimeout(res, 1500));
              continue;
            }
            throw err;
          } catch (e) {
            lastErr = e instanceof Error ? e : new Error(String(e));
            if (lastErr instanceof CloudQuotaError || attempt === 1) throw lastErr;
            await new Promise((res) => setTimeout(res, 1500));
          }
        }
        if (!resp) throw lastErr || new Error("Cloud upload failed");

        const data = JSON.parse(resp.bodyText) as {
          provider?: string;
          asr_model?: string;
          translation_model?: string | null;
          fallback_used?: boolean;
          user_status?: CloudUserStatus;
          route_reason?: string;
          detected_language?: string;
          segments?: CloudTranscriptCue[];
          quota?: CloudHealthInfo["quota"];
        };
        if (i === 0 && data.detected_language) detectedLanguage = data.detected_language;
        if (data.provider) providerName = data.provider;
        if (data.asr_model) asrModel = data.asr_model;
        if (data.translation_model) translationModel = data.translation_model;
        if (data.fallback_used) fallbackUsed = true;
        if (data.user_status) userStatus = data.user_status;
        if (data.route_reason) routeReason = data.route_reason;
        if (data.quota) lastQuota = data.quota;
        if (Array.isArray(data.segments)) {
          allCues.push(...data.segments);
        }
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

    for (let i = 0; i < extracted.chunks.length; i++) {
      if (opts.isCancelled()) throw new Error("Job cancelled by user");
      const ch = extracted.chunks[i];
      const basePct = 16 + Math.round((i / extracted.chunks.length) * 76);
      opts.onProgress(
        "transcribing",
        basePct,
        `Cloud AI transcribing & translating chunk ${i + 1}/${extracted.chunks.length}…`,
      );

      let data: {
        provider?: string;
        asr_model?: string;
        translation_model?: string | null;
        fallback_used?: boolean;
        user_status?: CloudUserStatus;
        route_reason?: string;
        detected_language?: string;
        segments?: CloudTranscriptCue[];
        quota?: CloudHealthInfo["quota"];
      } | null = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        if (opts.isCancelled()) throw new Error("Job cancelled by user");
        const form = new FormData();
        form.append("audio", ch.blob, ch.filename);
        form.append("source_language", opts.sourceLanguage || "auto");
        form.append("target_language", opts.targetLanguage || "en");
        form.append("offset_sec", String(ch.offsetSec));
        form.append("duration_sec", String(ch.durationSec));
        form.append("chunk_index", String(ch.index));
        form.append("job_id", opts.jobId);
        if (glossaryJson) form.append("glossary_json", glossaryJson);
        const byokHeaders = buildByokRequestHeaders();
        if (byokHeaders["X-Bayan-Gemini-Consent"] === "true") {
          form.append("allow_gemini_free_tier_consent", "true");
        }
        if (byokHeaders["X-Bayan-OpenRouter-Consent"] === "true") {
          form.append("allow_openrouter_free_consent", "true");
        }

        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 75_000);
        try {
          const resp = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "X-Bayan-Session": sessionId,
              "X-Bayan-Job-Id": opts.jobId,
              "X-Bayan-Chunk-Index": String(ch.index),
              ...byokHeaders,
            },
            body: form,
            signal: ctrl.signal,
          });
          const bodyText = await resp.text();
          if (resp.ok) {
            data = JSON.parse(bodyText);
            break;
          }
          const err = parseWorkerError(resp.status, bodyText);
          if (resp.status >= 500 && attempt === 0) {
            await new Promise((res) => setTimeout(res, 1500));
            continue;
          }
          throw err;
        } catch (e) {
          if (e instanceof CloudQuotaError || attempt === 1) throw e;
          await new Promise((res) => setTimeout(res, 1500));
        } finally {
          window.clearTimeout(timer);
        }
      }

      if (data) {
        if (i === 0 && data.detected_language) detectedLanguage = data.detected_language;
        if (data.provider) providerName = data.provider;
        if (data.asr_model) asrModel = data.asr_model;
        if (data.translation_model) translationModel = data.translation_model;
        if (data.fallback_used) fallbackUsed = true;
        if (data.user_status) userStatus = data.user_status;
        if (data.route_reason) routeReason = data.route_reason;
        if (data.quota) lastQuota = data.quota;
        if (Array.isArray(data.segments)) {
          allCues.push(...data.segments);
        }
      }
    }
  }

  opts.onProgress("translating", 95, "Synchronizing captions & applying scholarly glossary…");
  allCues.sort((a, b) => a.start_sec - b.start_sec);

  return {
    provider: providerName,
    asrModel,
    translationModel,
    fallbackUsed,
    userStatus,
    routeReason,
    detectedLanguage,
    durationSec: totalDurationSec,
    chunkCount,
    cues: allCues,
    quota: lastQuota,
  };
}
