/**
 * Bayan Studio v6 — Groq Speech & Contextual Translation Provider
 *
 * Verified official Groq model capability boundaries:
 * - whisper-large-v3-turbo -> /audio/transcriptions ONLY (fastest, word + segment timestamps)
 * - whisper-large-v3       -> /audio/transcriptions AND /audio/translations (direct speech -> English)
 * - Free tier limits: 20 RPM, 2,000 RPD, 7,200 audio sec/hr, 28,800 audio sec/day, 25 MB max file size.
 * - Real rate-limit header inspection (`x-ratelimit-remaining-*`, `retry-after`) feeds router cooldowns.
 */

import {
  type AsrRequest,
  type AsrResult,
  type Env,
  type ProviderHealthSnapshot,
  type RateLimitSnapshot,
  type SpeechTranslateRequest,
  type TextTranslateRequest,
  type TextTranslateResult,
  type WordStamp,
  buildArabicWhisperPrompt,
  buildTranslationSystemPrompt,
  extractJsonArray,
  normalizeLangShort,
  normalizeTargetLang,
  parseNumberedLines,
  validateTranslatedOutput,
} from "./types";

const MAX_GROQ_FREE_BYTES = 24 * 1024 * 1024; // Safety margin below Groq's 25 MB free-tier upload cap
let groqCooldownUntilMs = 0;
let groqLastRemainingReq: number | null = null;

function parseRetryAfterSec(headers: Headers): number {
  const raw = headers.get("retry-after");
  if (!raw) return 60;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) return Math.min(3600, Math.ceil(num));
  const dt = Date.parse(raw);
  if (!Number.isNaN(dt)) return Math.max(10, Math.min(3600, Math.ceil((dt - Date.now()) / 1000)));
  return 60;
}

function extractRateLimitSnapshot(headers: Headers): RateLimitSnapshot {
  return {
    limit_requests: headers.get("x-ratelimit-limit-requests"),
    remaining_requests: headers.get("x-ratelimit-remaining-requests"),
    reset_requests: headers.get("x-ratelimit-reset-requests"),
    limit_tokens: headers.get("x-ratelimit-limit-tokens"),
    remaining_tokens: headers.get("x-ratelimit-remaining-tokens"),
    limit_audio_seconds: headers.get("x-ratelimit-limit-audio-seconds"),
    remaining_audio_seconds: headers.get("x-ratelimit-remaining-audio-seconds"),
  };
}

function inspectGroqRateHeaders(headers: Headers): number | null {
  const remReq = headers.get("x-ratelimit-remaining-requests");
  if (remReq !== null) {
    const parsed = Number(remReq);
    if (Number.isFinite(parsed)) {
      groqLastRemainingReq = parsed;
      if (parsed <= 0) {
        groqCooldownUntilMs = Math.max(groqCooldownUntilMs, Date.now() + 65_000);
      }
      return parsed;
    }
  }
  return groqLastRemainingReq;
}

export function getGroqHealth(env: Env, groqAudioSecUsed: number, groqAudioSecBudget: number): ProviderHealthSnapshot {
  const configured = Boolean(env.GROQ_API_KEY?.trim());
  const now = Date.now();
  const inCooldown = groqCooldownUntilMs > now;
  const exhausted = groqAudioSecUsed >= groqAudioSecBudget;

  return {
    id: "groq_speech_api",
    display_name: "Groq Speech API",
    configured,
    live_active: configured && !exhausted && !inCooldown,
    status: !configured
      ? "standby_unconfigured"
      : exhausted
        ? "quota_exhausted"
        : inCooldown
          ? "cooldown"
          : "ready",
    capabilities: {
      asr: true,
      direct_speech_to_english: true, // via whisper-large-v3 ONLY (not turbo)
      contextual_text_translation: true,
      word_timestamps: true,
    },
    models: {
      asr: ["whisper-large-v3-turbo", "whisper-large-v3"],
      speech_translation: ["whisper-large-v3"],
      text_translation: ["qwen/qwen3.8-27b", "llama-3.3-70b-versatile", "openai/gpt-oss-120b"],
    },
    privacy: {
      zero_data_retention: true, // when ZDR enabled in GroqConsole Data Controls; no model training contractually
      trains_on_free_tier_data: false,
      requires_training_consent: false,
      policy_summary: "Groq contractually does not train on API audio/text; enable Zero Data Retention toggle in GroqConsole Data Controls.",
    },
    limits: {
      max_upload_bytes: MAX_GROQ_FREE_BYTES,
      free_quota_summary: "20 RPM, 2,000 RPD, 7,200 audio sec/hr, 28,800 audio sec/day (~8 hrs/day), 25 MB max file (org-shared, 429 hard stop).",
    },
    cooldown_until_iso: inCooldown ? new Date(groqCooldownUntilMs).toISOString() : null,
  };
}

export function isGroqEligible(
  env: Env,
  byteLength: number,
  groqAudioSecUsed: number,
  groqAudioSecBudget: number,
  byokKey?: string,
): boolean {
  const key = (byokKey || env.GROQ_API_KEY || "").trim();
  if (!key) return false;
  if (byteLength > MAX_GROQ_FREE_BYTES) return false;
  if (!byokKey && groqAudioSecUsed >= groqAudioSecBudget) return false;
  if (!byokKey && Date.now() < groqCooldownUntilMs) return false;
  return true;
}

export async function runGroqAsr(
  env: Env,
  req: AsrRequest,
  model: "whisper-large-v3-turbo" | "whisper-large-v3" = "whisper-large-v3-turbo",
  byokKey?: string,
): Promise<AsrResult> {
  const apiKey = (byokKey || env.GROQ_API_KEY || "").trim();
  if (!apiKey) throw new Error("GROQ_UNCONFIGURED");
  const t0 = Date.now();

  const form = new FormData();
  const safeBytes = new Uint8Array(req.audioBytes.byteLength);
  safeBytes.set(req.audioBytes);
  form.append("file", new Blob([safeBytes], { type: req.mimeType || "audio/mp4" }), req.filename || "chunk.m4a");
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");
  form.append("temperature", req.gapRecovery ? "0.2" : "0");
  if (req.whisperLang) form.append("language", req.whisperLang);
  const whisperPrompt = buildArabicWhisperPrompt(req.sourceLanguage, [], req.asrPrompt);
  if (whisperPrompt) form.append("prompt", whisperPrompt);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const resp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: ctrl.signal,
    });

    const rem = byokKey ? null : inspectGroqRateHeaders(resp.headers);
    const rlSnap = extractRateLimitSnapshot(resp.headers);
    if (!resp.ok) {
      if (!byokKey) {
        if (resp.status === 401 || resp.status === 403) {
          groqCooldownUntilMs = Date.now() + 600_000;
        } else if (resp.status === 429) {
          const waitSec = parseRetryAfterSec(resp.headers);
          groqCooldownUntilMs = Date.now() + waitSec * 1000;
        } else if (resp.status >= 500) {
          groqCooldownUntilMs = Date.now() + 20_000;
        }
      }
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`GROQ_${resp.status}: ${errTxt.slice(0, 220)}`);
    }

    const data = (await resp.json()) as {
      text?: string;
      language?: string;
      duration?: number;
      words?: Array<{ word?: string; start?: number; end?: number }>;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
    };

    const allWords: WordStamp[] = (data.words || [])
      .filter((w) => typeof w.word === "string" && w.word.trim())
      .map((w) => ({
        word: (w.word || "").trim(),
        start: Number((w.start ?? 0).toFixed(3)),
        end: Number((w.end ?? w.start ?? 0).toFixed(3)),
      }));

    const segs = (data.segments || [])
      .filter((s) => typeof s.text === "string" && s.text.trim())
      .map((s) => {
        const sStart = Number((s.start ?? 0).toFixed(3));
        const sEnd = Number((s.end ?? sStart + 1).toFixed(3));
        const segWords = allWords.filter((w) => w.start >= sStart - 0.15 && w.end <= sEnd + 0.15);
        return {
          start: sStart,
          end: Math.max(sStart + 0.25, sEnd),
          text: (s.text || "").trim(),
          words: segWords,
        };
      });

    if (!segs.length && data.text?.trim()) {
      segs.push({
        start: 0,
        end: Math.max(1, Number(data.duration || req.declaredDurationSec || 3)),
        text: data.text.trim(),
        words: allWords,
      });
    }

    return {
      provider: "groq_speech_api",
      model,
      detectedLanguage: normalizeLangShort(data.language || req.whisperLang || "ar"),
      durationSec: Number(data.duration || (segs.length ? segs[segs.length - 1].end : req.declaredDurationSec || 1)),
      segments: segs,
      latencyMs: Date.now() - t0,
      estNeurons: 0,
      rateLimitRemaining: rem,
      rateLimitHeaders: rlSnap,
      byokUsed: Boolean(byokKey),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Direct Speech-to-English Translation via Groq `/audio/translations`.
 * Explicitly uses `whisper-large-v3` (per Groq docs, `whisper-large-v3-turbo` does NOT support translations).
 */
export async function runGroqDirectSpeechToEnglish(
  env: Env,
  req: SpeechTranslateRequest,
  byokKey?: string,
): Promise<AsrResult> {
  const apiKey = (byokKey || env.GROQ_API_KEY || "").trim();
  if (!apiKey) throw new Error("GROQ_UNCONFIGURED");
  const t0 = Date.now();

  const form = new FormData();
  const safeBytes = new Uint8Array(req.audioBytes.byteLength);
  safeBytes.set(req.audioBytes);
  form.append("file", new Blob([safeBytes], { type: req.mimeType || "audio/mp4" }), req.filename || "chunk.m4a");
  form.append("model", "whisper-large-v3");
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 50_000);
  try {
    const resp = await fetch("https://api.groq.com/openai/v1/audio/translations", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: ctrl.signal,
    });
    const rem = byokKey ? null : inspectGroqRateHeaders(resp.headers);
    const rlSnap = extractRateLimitSnapshot(resp.headers);
    if (!resp.ok) {
      if (!byokKey) {
        if (resp.status === 401 || resp.status === 403) {
          groqCooldownUntilMs = Date.now() + 600_000;
        } else if (resp.status === 429) {
          groqCooldownUntilMs = Date.now() + parseRetryAfterSec(resp.headers) * 1000;
        }
      }
      throw new Error(`GROQ_TRANSLATE_${resp.status}`);
    }
    const data = (await resp.json()) as {
      text?: string;
      duration?: number;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
    };
    const segs = (data.segments || [])
      .filter((s) => typeof s.text === "string" && s.text.trim())
      .map((s) => ({
        start: Number((s.start ?? 0).toFixed(3)),
        end: Math.max(Number((s.start ?? 0).toFixed(3)) + 0.25, Number((s.end ?? 1).toFixed(3))),
        text: (s.text || "").trim(),
        words: [] as WordStamp[],
      }));
    if (!segs.length && data.text?.trim()) {
      segs.push({ start: 0, end: Math.max(1, Number(data.duration || req.declaredDurationSec || 3)), text: data.text.trim(), words: [] });
    }
    return {
      provider: "groq_speech_api",
      model: "whisper-large-v3",
      detectedLanguage: "en",
      durationSec: Number(data.duration || (segs.length ? segs[segs.length - 1].end : req.declaredDurationSec || 1)),
      segments: segs,
      latencyMs: Date.now() - t0,
      estNeurons: 0,
      rateLimitRemaining: rem,
      rateLimitHeaders: rlSnap,
      byokUsed: Boolean(byokKey),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runGroqContextualTranslation(
  env: Env,
  req: TextTranslateRequest,
  byokKey?: string,
): Promise<TextTranslateResult> {
  const apiKey = (byokKey || env.GROQ_API_KEY || "").trim();
  if (!apiKey) throw new Error("GROQ_UNCONFIGURED");
  const t0 = Date.now();
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const defaultCandidates =
    normTgt === "bn"
      ? ["qwen/qwen3.8-27b", "llama-3.3-70b-versatile", "openai/gpt-oss-120b"]
      : ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"];
  const candidates =
    req.preferredMtModel && defaultCandidates.includes(req.preferredMtModel)
      ? [req.preferredMtModel, ...defaultCandidates.filter((m) => m !== req.preferredMtModel)]
      : defaultCandidates;
  let usedModel = candidates[0];
  const resultMap = new Map<number, string>();
  const batchSize = 14;

  for (let i = 0; i < req.cues.length; i += batchSize) {
    const batch = req.cues.slice(i, i + batchSize);
    const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, normTgt, req.glossary, req.previousContext);
    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));

    let batchResolved = false;
    let lastErr: Error | null = null;
    for (const model of candidates) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25_000);
      try {
        const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: Math.min(4096, Math.max(512, batch.length * (normTgt === "bn" ? 200 : 110))),
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPayload },
            ],
          }),
          signal: ctrl.signal,
        });

        if (!byokKey) inspectGroqRateHeaders(resp.headers);
        if (!resp.ok) {
          if (!byokKey && resp.status === 429) groqCooldownUntilMs = Date.now() + parseRetryAfterSec(resp.headers) * 1000;
          lastErr = new Error(`GROQ_MT_${resp.status}`);
          continue;
        }

        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = (data?.choices?.[0]?.message?.content || "").trim();
        if (!content) {
          lastErr = new Error(`GROQ_MT_EMPTY:${model}`);
          continue;
        }

        const batchMap = new Map<number, string>();
        const parsed = extractJsonArray(content);
        if (parsed) {
          for (const item of parsed) {
            if (batch.some((b) => b.id === item.id) && item.translation) {
              batchMap.set(item.id, item.translation);
            }
          }
        }
        if (batchMap.size < batch.length) {
          const lines = parseNumberedLines(content, batch.map((b) => b.id));
          for (const [k, v] of lines.entries()) {
            if (!batchMap.has(k)) batchMap.set(k, v);
          }
        }

        const validation = validateTranslatedOutput(batch, batchMap, normTgt, req.sourceLanguage);
        if (validation.valid) {
          for (const [k, v] of batchMap.entries()) resultMap.set(k, v);
          usedModel = model;
          lastErr = null;
          batchResolved = true;
          break;
        }
        lastErr = new Error(`TARGET_LANGUAGE_MISMATCH: Groq ${model} (${validation.reason})`);
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timer);
      }
    }
    if (!batchResolved) {
      throw lastErr || new Error(`TARGET_LANGUAGE_MISMATCH: Groq could not produce valid ${normTgt} translation.`);
    }
  }

  return {
    provider: "groq_speech_api",
    modelUsed: usedModel,
    translations: resultMap,
    latencyMs: Date.now() - t0,
    estNeurons: 0,
    fallbackUsed: false,
    byokUsed: Boolean(byokKey),
  };
}
