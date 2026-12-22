/**
 * Bayan Studio v6 — Unified Multi-Provider AI Engine Contracts & Shared Utilities
 */

export interface Env {
  AI: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
  DB?: D1Database;
  QUOTA_KV?: KVNamespace;
  GROQ_API_KEY?: string;
  GEMINI_API_KEY?: string;
  AZURE_SPEECH_KEY?: string;
  AZURE_SPEECH_REGION?: string;
  OPENROUTER_API_KEY?: string;
  QWEN_API_KEY?: string;
  QWEN_BASE_URL?: string;
  SAMBANOVA_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_ENVIRONMENT?: string;
  ADMIN_DASHBOARD_KEY?: string;
  GUEST_TOKEN_SECRET?: string;
  GUEST_IP_DAILY_AUDIO_SEC_CAP?: string;
  API_VERSION?: string;
  DAILY_NEURON_BUDGET?: string;
  GROQ_DAILY_AUDIO_SEC_BUDGET?: string;
  AZURE_MONTHLY_AUDIO_SEC_BUDGET?: string;
  OPENROUTER_DAILY_REQ_BUDGET?: string;
  MAX_CHUNK_BYTES?: string;
  MAX_CHUNK_DURATION_SEC?: string;
  MAX_JOB_DURATION_SEC?: string;
  MAX_SESSION_CHUNKS_PER_DAY?: string;
  MAX_IP_CHUNKS_PER_HOUR?: string;
  PRIMARY_ASR_MODEL?: string;
  FALLBACK_ASR_MODEL?: string;
  PRIMARY_MT_MODEL?: string;
  FALLBACK_MT_MODEL?: string;
}

export type ProviderId =
  | "groq_speech_api"
  | "cloudflare_workers_ai"
  | "alibaba_qwen_ap_se1"
  | "sambanova_preview_bench"
  | "azure_speech_f0"
  | "google_gemini_free_consented"
  | "openrouter_free_text";

/**
 * Optional Bring-Your-Own-Key credentials passed per-request via HTTPS headers.
 * Strictly request-scoped in Worker memory: NEVER persisted in D1/KV, NEVER logged, NEVER echoed.
 */
export interface ByokCredentials {
  groqApiKey?: string;
  geminiApiKey?: string;
  azureSpeechKey?: string;
  azureSpeechRegion?: string;
  openRouterApiKey?: string;
}

export type UserFriendlyStatus =
  | "cloud_ai_ready"
  | "cloud_ai_processing"
  | "alternative_provider_active"
  | "temporary_provider_unavailable"
  | "daily_free_capacity_exhausted"
  | "retry_later";

export interface WordStamp {
  word: string;
  start: number;
  end: number;
}

export interface RawSegment {
  start: number;
  end: number;
  text: string;
  words: WordStamp[];
}

export interface OutputSegment {
  start_sec: number;
  end_sec: number;
  original_text: string;
  translated_text: string;
  words: WordStamp[];
}

export interface GlossaryEntry {
  source_term: string;
  target_term: string;
}

export interface RateLimitSnapshot {
  limit_requests?: string | null;
  remaining_requests?: string | null;
  reset_requests?: string | null;
  limit_tokens?: string | null;
  remaining_tokens?: string | null;
  limit_audio_seconds?: string | null;
  remaining_audio_seconds?: string | null;
}

export interface AsrRequest {
  audioBytes: Uint8Array;
  filename: string;
  mimeType: string;
  sourceLanguage: string; // e.g. "auto", "ar", "ar-eg", "ur", "bn"
  whisperLang?: string;
  declaredDurationSec: number;
  allowGeminiFreeTierConsent?: boolean;
  groqModelOverride?: "whisper-large-v3-turbo" | "whisper-large-v3";
  groqDirectTranslate?: boolean;
  preferredAsrProvider?: "auto" | "groq" | "cloudflare" | "qwen" | "azure" | "gemini";
  allowFallback?: boolean;
  asrPrompt?: string;
  gapRecovery?: boolean;
}

export interface AsrResult {
  provider: ProviderId;
  model: string;
  detectedLanguage: string;
  durationSec: number;
  segments: RawSegment[];
  latencyMs: number;
  estNeurons: number;
  rateLimitRemaining?: number | null;
  rateLimitHeaders?: RateLimitSnapshot;
  byokUsed?: boolean;
}

export interface SpeechTranslateRequest {
  audioBytes: Uint8Array;
  filename: string;
  mimeType: string;
  declaredDurationSec: number;
}

export interface TextTranslateRequest {
  cues: Array<{ id: number; text: string }>;
  sourceLanguage: string;
  targetLanguage: string;
  glossary: GlossaryEntry[];
  allowGeminiFreeTierConsent?: boolean;
  allowOpenRouterFreeConsent?: boolean;
  preferredMtProvider?: "auto" | "groq" | "cloudflare" | "gemini" | "openrouter" | "sambanova";
  preferredMtModel?: string;
  allowFallback?: boolean;
  previousContext?: string;
}

export interface TextTranslateResult {
  provider: ProviderId | "passthrough";
  modelUsed: string;
  translations: Map<number, string>;
  latencyMs: number;
  estNeurons: number;
  fallbackUsed: boolean;
  byokUsed?: boolean;
}

export interface ProviderHealthSnapshot {
  id: ProviderId;
  display_name: string;
  configured: boolean;
  live_active: boolean;
  status: "ready" | "standby_unconfigured" | "cooldown" | "quota_exhausted" | "opt_in_only";
  capabilities: {
    asr: boolean;
    direct_speech_to_english: boolean;
    contextual_text_translation: boolean;
    word_timestamps: boolean;
  };
  models: {
    asr?: string[];
    speech_translation?: string[];
    text_translation?: string[];
  };
  privacy: {
    zero_data_retention: boolean;
    trains_on_free_tier_data: boolean;
    requires_training_consent: boolean;
    policy_summary: string;
  };
  limits: {
    max_upload_bytes: number;
    free_quota_summary: string;
  };
  cooldown_until_iso?: string | null;
}

export interface FallbackEventRecord {
  stage: "asr" | "translation";
  from_provider: string;
  to_provider: string;
  reason: string;
  category?: string;
}

export interface TranslationCoverage {
  total: number;
  translated: number;
  missing_ids: number[];
  complete: boolean;
}

export interface TranscribeChunkResponse {
  job_id: string;
  chunk_index: number;
  diagnostic_id?: string;
  status: "completed" | "partial_translation";
  user_status: UserFriendlyStatus;
  cached_idempotent?: boolean;
  provider: ProviderId;
  translation_provider: ProviderId | "passthrough" | null;
  asr_model: string;
  translation_model: string | null;
  fallback_used: boolean;
  fallback_events?: FallbackEventRecord[];
  byok_used?: boolean;
  route_reason: string;
  translation_route_reason?: string;
  translation_coverage?: TranslationCoverage;
  translation_error?: string | null;
  detected_language: string;
  target_language: string;
  target_locale: string;
  duration_sec: number;
  latency_ms: number;
  rate_limit_headers?: RateLimitSnapshot;
  segments: OutputSegment[];
  diagnostics?: {
    source_language: string;
    target_language: string;
    target_locale: string;
    asr_provider: ProviderId;
    asr_model: string;
    translation_provider: ProviderId | "passthrough" | null;
    translation_model: string | null;
    status: string;
    error_code: string | null;
  };
  privacy_applied: {
    audio_provider: ProviderId;
    translation_provider?: ProviderId | "passthrough" | null;
    video_uploaded: false;
    audio_only: true;
    zero_data_retention: boolean;
    byok_key_stored_on_server: false;
  };
  quota: {
    daily_neurons_used: number;
    daily_neuron_budget: number;
    daily_pct_used: number;
    groq_audio_sec_used?: number;
    groq_audio_sec_budget?: number;
    azure_monthly_audio_sec_used?: number;
    azure_monthly_audio_sec_budget?: number;
    openrouter_daily_reqs_used?: number;
    openrouter_daily_req_budget?: number;
    resets_at_utc: string;
    resets_at_bst_label?: string;
    user_daily_limit_minutes?: number;
    user_daily_used_minutes?: number;
    user_daily_remaining_minutes?: number;
    user_plan_id?: string;
  };
}

export const DIALECT_NAMES: Record<string, string> = {
  ar: "Arabic (Modern Standard Arabic)",
  "ar-msa": "Arabic (Modern Standard Arabic)",
  "ar-sa": "Gulf Arabic",
  "ar-gulf": "Gulf Arabic",
  "ar-eg": "Egyptian Arabic",
  "ar-egyptian": "Egyptian Arabic",
  "ar-lb": "Levantine Arabic",
  "ar-lev": "Levantine Arabic",
  "ar-levantine": "Levantine Arabic",
  "ar-ma": "Moroccan / Maghrebi Arabic",
  "ar-moroccan": "Moroccan / Maghrebi Arabic",
  ur: "Urdu",
  fa: "Persian (Farsi)",
  bn: "Bengali",
  tr: "Turkish",
  hi: "Hindi",
  en: "English",
  fr: "French",
  es: "Spanish",
  id: "Indonesian",
  ms: "Malay",
  de: "German",
};

export const TARGET_LANG_NAMES: Record<string, string> = {
  en: "English",
  "en-us": "English",
  ar: "Arabic (Modern Standard Arabic)",
  ur: "Urdu",
  bn: "Bangla (বাংলা — Bangladeshi standard Bengali)",
  "bn-bd": "Bangla (বাংলা — Bangladeshi standard Bengali)",
  fa: "Persian (Farsi)",
  tr: "Turkish",
  fr: "French",
  es: "Spanish",
  id: "Indonesian",
  de: "German",
  hi: "Hindi",
};

export function normalizeTargetLang(raw: string | null | undefined): { code: string; locale: string } {
  const s = (raw || "en").trim().toLowerCase();
  if (!s || s === "en" || s === "en-us" || s === "en-gb" || s === "english") {
    return { code: "en", locale: "en-US" };
  }
  if (s === "bn" || s === "bn-bd" || s === "bn-in" || s === "bangla" || s === "bengali" || s === "বাংলা") {
    return { code: "bn", locale: "bn-BD" };
  }
  if (s === "none" || s === "off") {
    return { code: "none", locale: "none" };
  }
  const alias: Record<string, { code: string; locale: string }> = {
    arabic: { code: "ar", locale: "ar" },
    ar: { code: "ar", locale: "ar" },
    urdu: { code: "ur", locale: "ur-PK" },
    ur: { code: "ur", locale: "ur-PK" },
    persian: { code: "fa", locale: "fa-IR" },
    farsi: { code: "fa", locale: "fa-IR" },
    fa: { code: "fa", locale: "fa-IR" },
    turkish: { code: "tr", locale: "tr-TR" },
    tr: { code: "tr", locale: "tr-TR" },
    hindi: { code: "hi", locale: "hi-IN" },
    hi: { code: "hi", locale: "hi-IN" },
    french: { code: "fr", locale: "fr-FR" },
    fr: { code: "fr", locale: "fr-FR" },
    spanish: { code: "es", locale: "es-ES" },
    es: { code: "es", locale: "es-ES" },
    indonesian: { code: "id", locale: "id-ID" },
    id: { code: "id", locale: "id-ID" },
    german: { code: "de", locale: "de-DE" },
    de: { code: "de", locale: "de-DE" },
  };
  if (alias[s]) return alias[s];
  const base = s.split("-")[0].slice(0, 2);
  if (alias[base]) return alias[base];
  return { code: base || "en", locale: base || "en-US" };
}

export const WHISPER_LANG_CODE: Record<string, string> = {
  ar: "ar",
  "ar-msa": "ar",
  "ar-sa": "ar",
  "ar-gulf": "ar",
  "ar-eg": "ar",
  "ar-egyptian": "ar",
  "ar-lb": "ar",
  "ar-lev": "ar",
  "ar-levantine": "ar",
  "ar-ma": "ar",
  "ar-moroccan": "ar",
  ur: "ur",
  fa: "fa",
  bn: "bn",
  tr: "tr",
  hi: "hi",
  en: "en",
  fr: "fr",
  es: "es",
  id: "id",
  ms: "ms",
  de: "de",
};

export function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentUtcHourKey(): string {
  return new Date().toISOString().slice(0, 13);
}

export function nextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

export function secondsUntilUtcMidnight(): number {
  const diff = Math.floor((new Date(nextUtcMidnightIso()).getTime() - Date.now()) / 1000);
  return Math.max(60, diff);
}

export async function sha256Short(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  const arr = Array.from(new Uint8Array(buf)).slice(0, 10);
  return arr.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    let bin = "";
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
    parts.push(bin);
  }
  return btoa(parts.join(""));
}

export function normalizeLangShort(raw: string): string {
  const s = (raw || "").trim().toLowerCase();
  const map: Record<string, string> = {
    arabic: "ar",
    english: "en",
    urdu: "ur",
    persian: "fa",
    farsi: "fa",
    bengali: "bn",
    bangla: "bn",
    "bn-bd": "bn",
    "bn-in": "bn",
    turkish: "tr",
    hindi: "hi",
    french: "fr",
    spanish: "es",
    indonesian: "id",
    malay: "ms",
    german: "de",
  };
  if (map[s]) return map[s];
  if (s.startsWith("ar-")) return s;
  return s.slice(0, 2) || "ar";
}

/**
 * Splits long Whisper segments into readable subtitle cues (~<=14 words / <=88 chars)
 * using verified word-level timestamps when available.
 */
export function splitLongSegmentsByWords(segs: RawSegment[], offsetSec: number): RawSegment[] {
  const out: RawSegment[] = [];
  for (const seg of segs) {
    const shiftedWords = seg.words.map((w) => ({
      word: w.word,
      start: Number((w.start + offsetSec).toFixed(3)),
      end: Number((w.end + offsetSec).toFixed(3)),
    }));
    const s0 = Number((seg.start + offsetSec).toFixed(3));
    const e0 = Number((seg.end + offsetSec).toFixed(3));

    if (shiftedWords.length >= 12 && seg.text.length > 88) {
      let buf: WordStamp[] = [];
      let charLen = 0;
      for (const w of shiftedWords) {
        const nextLen = charLen + (buf.length ? 1 : 0) + w.word.length;
        const isPunctBreak = buf.length >= 5 && /[.!?؟،,;]$/.test(buf[buf.length - 1].word);
        if (buf.length >= 11 || nextLen > 84 || isPunctBreak) {
          const text = buf.map((b) => b.word).join(" ").trim();
          if (text) {
            out.push({
              start: buf[0].start,
              end: Math.max(buf[0].start + 0.35, buf[buf.length - 1].end),
              text,
              words: buf,
            });
          }
          buf = [w];
          charLen = w.word.length;
        } else {
          buf.push(w);
          charLen = nextLen;
        }
      }
      if (buf.length) {
        const text = buf.map((b) => b.word).join(" ").trim();
        if (text) {
          out.push({
            start: buf[0].start,
            end: Math.max(buf[0].start + 0.35, buf[buf.length - 1].end),
            text,
            words: buf,
          });
        }
      }
    } else {
      out.push({ start: s0, end: Math.max(s0 + 0.35, e0), text: seg.text, words: shiftedWords });
    }
  }
  return out;
}

export function extractJsonArray(rawText: string): Array<{ id: number; translation: string }> | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    return parsed
      .map((item, idx) => {
        if (typeof item === "string") {
          return { id: idx, translation: item.trim() };
        }
        const parsedId =
          typeof item?.id === "number"
            ? item.id
            : typeof item?.id === "string" && /^\d+$/.test(item.id.trim())
              ? Number(item.id.trim())
              : idx;
        const txt =
          typeof item?.translation === "string"
            ? item.translation.trim()
            : typeof item?.translated_text === "string"
              ? item.translated_text.trim()
              : typeof item?.text === "string"
                ? item.text.trim()
                : typeof item?.bn === "string"
                  ? item.bn.trim()
                  : typeof item?.en === "string"
                    ? item.en.trim()
                    : "";
        return { id: parsedId, translation: txt };
      })
      .filter((x) => x.translation.length > 0);
  } catch {
    return null;
  }
}

export function parseNumberedLines(rawText: string, expectedIds: number[]): Map<number, string> {
  const out = new Map<number, string>();
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^\[?(\d+)\]?\s*[:.\-|]\s*(.+)$/);
    if (m) {
      const id = Number(m[1]);
      if (expectedIds.includes(id)) {
        out.set(id, m[2].replace(/^["']|["']$/g, "").trim());
      }
    }
  }
  return out;
}

export interface TranslationValidationResult {
  valid: boolean;
  reason?: string;
  matchedCount: number;
  targetScriptRatio: number;
}

/**
 * Strictly verifies that translated cues actually conform to the requested target language script
 * so a model that silently outputs English (e.g. Llama 4 Scout on target_language="bn") or
 * contaminates Bangla with Devanagari is rejected immediately rather than silently accepted.
 */
export function validateTranslatedOutput(
  cues: Array<{ id: number; text: string }>,
  translations: Map<number, string>,
  targetLangRaw: string,
  sourceLangRaw: string,
): TranslationValidationResult {
  const tgt = normalizeTargetLang(targetLangRaw).code;
  const srcBase = normalizeLangShort(sourceLangRaw || "auto").slice(0, 2);

  let matchedCount = 0;
  const translatedTexts: string[] = [];
  for (const cue of cues) {
    const tr = (translations.get(cue.id) || "").trim();
    if (tr.length > 0) {
      matchedCount++;
      translatedTexts.push(tr);
    }
  }

  const requiredMatches = cues.length <= 3 ? cues.length : Math.ceil(cues.length * 0.75);
  if (matchedCount < requiredMatches) {
    return {
      valid: false,
      reason: `INSUFFICIENT_CUE_COVERAGE (${matchedCount}/${cues.length})`,
      matchedCount,
      targetScriptRatio: 0,
    };
  }

  const joined = translatedTexts.join(" ");
  const bengaliChars = (joined.match(/[\u0980-\u09FF]/g) || []).length;
  // Exclude U+0964 (।) and U+0965 (॥) because Bengali uses dari/double-dari as standard punctuation
  const devanagariChars = (joined.match(/[\u0900-\u0963\u0966-\u097F]/g) || []).length;
  const arabicChars = (joined.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (joined.match(/[A-Za-z]/g) || []).length;
  const totalScriptLetters = bengaliChars + devanagariChars + arabicChars + latinChars;

  // If the cues contain only numbers/symbols, accept as valid
  if (totalScriptLetters < 4) {
    return { valid: true, matchedCount, targetScriptRatio: 1 };
  }

  if (tgt === "bn") {
    const bnRatio = bengaliChars / totalScriptLetters;
    if (devanagariChars >= 2 && devanagariChars >= bengaliChars * 0.15) {
      return {
        valid: false,
        reason: `BANGLA_DEVANAGARI_CONTAMINATION (bn=${bengaliChars}, deva=${devanagariChars})`,
        matchedCount,
        targetScriptRatio: bnRatio,
      };
    }
    if (bengaliChars === 0 || bnRatio < 0.45) {
      return {
        valid: false,
        reason: `TARGET_LANGUAGE_MISMATCH_EXPECTED_BN (bnRatio=${bnRatio.toFixed(2)}, latin=${latinChars}, ar=${arabicChars})`,
        matchedCount,
        targetScriptRatio: bnRatio,
      };
    }
    return { valid: true, matchedCount, targetScriptRatio: bnRatio };
  }

  if (tgt === "en") {
    const enRatio = latinChars / totalScriptLetters;
    if (srcBase !== "en" && enRatio < 0.5) {
      return {
        valid: false,
        reason: `TARGET_LANGUAGE_MISMATCH_EXPECTED_EN (enRatio=${enRatio.toFixed(2)})`,
        matchedCount,
        targetScriptRatio: enRatio,
      };
    }
    return { valid: true, matchedCount, targetScriptRatio: enRatio };
  }

  if (tgt === "ar" || tgt === "ur" || tgt === "fa") {
    const arRatio = arabicChars / totalScriptLetters;
    if (arRatio < 0.45) {
      return {
        valid: false,
        reason: `TARGET_LANGUAGE_MISMATCH_EXPECTED_${tgt.toUpperCase()} (arRatio=${arRatio.toFixed(2)})`,
        matchedCount,
        targetScriptRatio: arRatio,
      };
    }
    return { valid: true, matchedCount, targetScriptRatio: arRatio };
  }

  if (tgt === "hi") {
    const hiRatio = devanagariChars / totalScriptLetters;
    if (hiRatio < 0.45) {
      return {
        valid: false,
        reason: `TARGET_LANGUAGE_MISMATCH_EXPECTED_HI (hiRatio=${hiRatio.toFixed(2)})`,
        matchedCount,
        targetScriptRatio: hiRatio,
      };
    }
    return { valid: true, matchedCount, targetScriptRatio: hiRatio };
  }

  return { valid: true, matchedCount, targetScriptRatio: 1 };
}

export interface SegmentCompletenessResult {
  complete: boolean;
  validTranslations: Map<number, string>;
  missingIds: number[];
  invalidIds: number[];
  total: number;
  translated: number;
  reason?: string;
}

/**
 * Validates EVERY single cue individually so no segment can silently come back empty,
 * wrong-script, or copied verbatim from a different-script source language.
 */
export function isSingleCueTranslationValid(
  sourceText: string,
  translatedText: string,
  targetLangRaw: string,
  sourceLangRaw: string,
): { ok: boolean; reason?: string } {
  const tr = (translatedText || "").trim();
  if (!tr) return { ok: false, reason: "EMPTY_TRANSLATION" };

  const tgt = normalizeTargetLang(targetLangRaw).code;
  const srcBase = normalizeLangShort(sourceLangRaw || "auto").slice(0, 2);
  if (tgt === "none" || (srcBase !== "au" && srcBase === tgt)) {
    return { ok: true };
  }

  const bengaliChars = (tr.match(/[\u0980-\u09FF]/g) || []).length;
  const devanagariChars = (tr.match(/[\u0900-\u0963\u0966-\u097F]/g) || []).length;
  const arabicChars = (tr.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (tr.match(/[A-Za-z]/g) || []).length;
  const totalLetters = bengaliChars + devanagariChars + arabicChars + latinChars;

  // Numeric/punctuation-only cue (e.g. "661", "...") is inherently script-neutral
  if (totalLetters < 3) return { ok: true };

  if (tgt === "bn") {
    if (devanagariChars >= 2 && devanagariChars >= bengaliChars * 0.2) {
      return { ok: false, reason: "BANGLA_DEVANAGARI_CONTAMINATION" };
    }
    if (bengaliChars === 0 || bengaliChars / totalLetters < 0.35) {
      return { ok: false, reason: "TARGET_LANGUAGE_MISMATCH_EXPECTED_BN" };
    }
    return { ok: true };
  }

  if (tgt === "en") {
    if (srcBase !== "en" && latinChars / totalLetters < 0.45) {
      return { ok: false, reason: "TARGET_LANGUAGE_MISMATCH_EXPECTED_EN" };
    }
    // Catch verbatim non-Latin source copy
    const srcNonLatin = (sourceText.match(/[\u0600-\u06FF\u0980-\u09FF\u0900-\u097F]/g) || []).length;
    if (srcNonLatin >= 4 && tr === sourceText.trim()) {
      return { ok: false, reason: "UNTRANSLATED_SOURCE_COPY" };
    }
    return { ok: true };
  }

  if (tgt === "ar" || tgt === "ur" || tgt === "fa") {
    if (arabicChars === 0 || arabicChars / totalLetters < 0.4) {
      return { ok: false, reason: `TARGET_LANGUAGE_MISMATCH_EXPECTED_${tgt.toUpperCase()}` };
    }
    return { ok: true };
  }

  if (tgt === "hi") {
    if (devanagariChars === 0 || devanagariChars / totalLetters < 0.4) {
      return { ok: false, reason: "TARGET_LANGUAGE_MISMATCH_EXPECTED_HI" };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function validateSegmentTranslationCompleteness(
  cues: Array<{ id: number; text: string }>,
  translations: Map<number, string>,
  targetLangRaw: string,
  sourceLangRaw: string,
): SegmentCompletenessResult {
  const validTranslations = new Map<number, string>();
  const missingIds: number[] = [];
  const invalidIds: number[] = [];
  let firstReason: string | undefined;

  for (const cue of cues) {
    const raw = (translations.get(cue.id) || "").trim();
    if (!raw) {
      missingIds.push(cue.id);
      if (!firstReason) firstReason = "MISSING_SEGMENT_TRANSLATION";
      continue;
    }
    const check = isSingleCueTranslationValid(cue.text, raw, targetLangRaw, sourceLangRaw);
    if (!check.ok) {
      invalidIds.push(cue.id);
      if (!firstReason) firstReason = check.reason;
      continue;
    }
    validTranslations.set(cue.id, raw);
  }

  return {
    complete: missingIds.length === 0 && invalidIds.length === 0,
    validTranslations,
    missingIds,
    invalidIds,
    total: cues.length,
    translated: validTranslations.size,
    reason: firstReason,
  };
}

export function buildArabicWhisperPrompt(
  sourceLang: string,
  glossary: GlossaryEntry[] = [],
  customPrompt?: string,
): string | undefined {
  const parts: string[] = [];
  if ((sourceLang || "").toLowerCase().startsWith("ar")) {
    parts.push(
      "القرآن الكريم، السنة النبوية، الفقه الإسلامي، المذهب، الجنازة، الإمام، الصبيان، الخناثى، ابن عثيمين، ابن تيمية، ابن القيم، أبو سعيد الخدري، ابن عباس، الخرقي، الشفاعة، الصواب، تقديم وتأخير.",
    );
  }
  const glossTerms = (glossary || [])
    .map((g) => (g.source_term || "").trim())
    .filter(Boolean)
    .slice(0, 12);
  if (glossTerms.length) parts.push(glossTerms.join("، "));
  if (customPrompt?.trim()) parts.push(customPrompt.trim().slice(0, 220));
  const merged = parts.join(" ").trim();
  return merged ? merged.slice(0, 480) : undefined;
}

export function buildTranslationSystemPrompt(
  sourceLangHint: string,
  targetLang: string,
  glossaryTerms: GlossaryEntry[] = [],
  previousContext?: string,
): string {
  const normTgt = normalizeTargetLang(targetLang);
  const srcName = DIALECT_NAMES[sourceLangHint] || DIALECT_NAMES[sourceLangHint.slice(0, 2)] || sourceLangHint;
  const tgtName = TARGET_LANG_NAMES[normTgt.code] || TARGET_LANG_NAMES[targetLang] || targetLang;
  const safeGlossary = Array.isArray(glossaryTerms) ? glossaryTerms : [];
  const glossaryBlock = safeGlossary.length
    ? `\nMandatory terminology glossary (preserve exact spellings in ${tgtName}):\n${safeGlossary
        .slice(0, 25)
        .map((g) => `- "${g.source_term}" -> "${g.target_term}"`)
        .join("\n")}`
    : "";
  const ctxBlock = previousContext?.trim()
    ? `\nPreceding subtitle context (maintain terminology & pronoun continuity, do NOT re-translate this context):\n${previousContext.trim().slice(0, 420)}`
    : "";

  if (normTgt.code === "bn") {
    return (
      `You are an expert video subtitle translator converting spoken ${srcName} into natural, readable Bangladeshi standard Bangla (বাংলা, locale bn-BD).\n` +
      `STRICT RULES:\n` +
      `1. EVERY SINGLE translation value MUST be written strictly in Bengali Unicode script (বাংলা লিপি). NEVER output English, NEVER output Hindi/Devanagari script, and NEVER output Romanized Banglish.\n` +
      `2. Write natural, smooth Bangladeshi standard Bangla suitable for video subtitles — avoid awkward literal word-for-word phrasing while preserving the speaker's exact meaning and tone.\n` +
      `3. Understand spoken dialects accurately (Arabic MSA, Egyptian, Gulf, Levantine, Maghrebi, Urdu, Persian, Hindi, English, Turkish) and translate idioms & classical Islamic Fiqh accurately (e.g. السنة = সুন্নাহ in religious context rather than "বছর"; المذهب = মাযহাব; الجنازة = জানাযা; الخناثى = খুনসা; الصواب = সঠিক মত; تقديم وتأخير = আগে-পরে বিন্যাস).\n` +
      `4. Preserve proper names, dates, numbers, and any Islamic or scholarly terminology faithfully in natural Bangladeshi Bangla usage ONLY when actually spoken in the source (e.g. হিজরি, ইমাম ইবনে তাইমিয়া, ইবনু উসাইমীন, কুরআন, হাদিস, সুন্নাহ, (সা.), (রহ.), (রা.)). Never replace neutral or non-Islamic greetings with religious greetings or add terms the speaker did not say.\n` +
      `5. Do NOT invent information, drop cues, or merge/split cue IDs. Keep lines concise for subtitles.\n` +
      `6. Return ONLY a valid JSON array matching the exact input IDs with no extra text: [{"id":0,"translation":"বাংলা অনুবাদ"}].${glossaryBlock}${ctxBlock}`
    );
  }

  if (normTgt.code === "en") {
    return (
      `You are an expert subtitle translator converting spoken ${srcName} into natural, idiomatic English.\n` +
      `Rules:\n` +
      `1. Translate each cue accurately in context of neighboring cues, understanding spoken dialects (Egyptian, Gulf, Levantine, Maghrebi, Urdu, Bengali, Persian, Turkish, Hindi) and classical Islamic Fiqh/Hadith terminology faithfully (e.g. السنة = the Sunnah in religious rulings, never "the year"; الجنازة = funeral prayer/Janazah; المذهب = the juristic school/Madhhab; الخناثى = intersex individuals, never slurs; أقرب للصواب = closer to what is correct; تقديم وتأخير = order of precedence/transposition).\n` +
      `2. Preserve proper names (e.g. Ibn Uthaymeen, Abu Sa'id al-Khudri, Ibn Abbas, Al-Khiraqi), Hijri dates (e.g. "661 AH"), numbers, and scholarly expressions faithfully.\n` +
      `3. Do NOT fabricate missing speech or drop cues. Keep translations concise and subtitle-ready.\n` +
      `4. Return ONLY a valid JSON array matching the exact input IDs: [{"id":0,"translation":"..."}].${glossaryBlock}${ctxBlock}`
    );
  }

  return (
    `You are an expert subtitle translator converting spoken ${srcName} into natural, idiomatic ${tgtName}.\n` +
    `Rules:\n` +
    `1. EVERY translation value MUST be written in ${tgtName} in its native script — NEVER fall back to English unless ${tgtName} is English.\n` +
    `2. Translate each cue accurately in context of neighboring cues, preserving proper names, dates, numbers, and Islamic/scholarly terminology faithfully.\n` +
    `3. Do NOT fabricate missing speech or drop cues. Keep translations concise and subtitle-ready.\n` +
    `4. Return ONLY a valid JSON array matching the exact input IDs: [{"id":0,"translation":"..."}].${glossaryBlock}${ctxBlock}`
  );
}
