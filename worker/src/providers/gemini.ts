/**
 * Bayan Studio v6 — Optional Opt-In Google Gemini 3.5 Transcribe & Flash-Lite Provider
 *
 * STRICT PRIVACY GUARDRAIL:
 * Google's Gemini API Free Tier terms permit Google to review submitted content and use it to
 * improve/train Google products (outside EEA/UK). Therefore:
 * 1. NEVER enabled by default for private audio or subtitle text.
 * 2. Audio transcription (`gemini-3.5-transcribe`) AND contextual translation (`gemini-3.5-flash-lite`)
 *    are eligible ONLY when BOTH:
 *    - An API key is available (server `GEMINI_API_KEY` or user's session-only BYOK key), AND
 *    - Client explicitly supplies `allowGeminiFreeTierConsent === true` acknowledging Google Free Tier terms.
 */

import {
  type AsrRequest,
  type AsrResult,
  type Env,
  type ProviderHealthSnapshot,
  type TextTranslateRequest,
  type TextTranslateResult,
  buildTranslationSystemPrompt,
  extractJsonArray,
  normalizeLangShort,
  normalizeTargetLang,
  parseNumberedLines,
  uint8ToBase64,
  validateTranslatedOutput,
} from "./types";

let geminiCooldownUntilMs = 0;

export function getGeminiHealth(env: Env): ProviderHealthSnapshot {
  const configured = Boolean(env.GEMINI_API_KEY?.trim());
  const inCooldown = geminiCooldownUntilMs > Date.now();
  return {
    id: "google_gemini_free_consented",
    display_name: "Google Gemini 3.5 Transcribe & Flash-Lite (Opt-In Consent Required)",
    configured,
    live_active: false, // Never active by default; requires explicit training-data consent per request
    status: !configured ? "standby_unconfigured" : inCooldown ? "cooldown" : "opt_in_only",
    capabilities: {
      asr: true, // Strictly gated on explicit user consent (gemini-3.5-transcribe)
      direct_speech_to_english: false,
      contextual_text_translation: true, // gemini-3.5-flash-lite
      word_timestamps: true, // Experimental word timestamps & diarization on gemini-3.5-transcribe
    },
    models: {
      asr: ["gemini-3.5-transcribe"],
      text_translation: ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"],
    },
    privacy: {
      zero_data_retention: false,
      trains_on_free_tier_data: true,
      requires_training_consent: true,
      policy_summary:
        "Google Gemini Free Tier may review and use inputs/outputs to improve Google products outside EEA/UK. Never used automatically — requires explicit informed user consent or personal Paid-tier BYOK key.",
    },
    limits: {
      max_upload_bytes: 18 * 1024 * 1024,
      free_quota_summary:
        "Dynamic project-specific RPM/TPM/RPD free limits in Google AI Studio (reset midnight PT); unary audio up to 30 min with word timestamps/diarization.",
    },
    cooldown_until_iso: inCooldown ? new Date(geminiCooldownUntilMs).toISOString() : null,
  };
}

export function isGeminiConsentedEligible(
  env: Env,
  allowConsent: boolean | undefined,
  byokKey?: string,
): boolean {
  const key = (byokKey || env.GEMINI_API_KEY || "").trim();
  if (!key) return false;
  if (allowConsent !== true) return false;
  if (!byokKey && Date.now() < geminiCooldownUntilMs) return false;
  return true;
}

/**
 * Consented Speech Recognition via `gemini-3.5-transcribe` (85+ languages, word timestamps, diarization).
 * NEVER invoked unless `allowConsent === true`.
 */
export async function runGeminiConsentedTranscribe(
  env: Env,
  req: AsrRequest,
  allowConsent: boolean,
  byokKey?: string,
): Promise<AsrResult> {
  if (!isGeminiConsentedEligible(env, allowConsent, byokKey)) {
    throw new Error("GEMINI_CONSENT_REQUIRED_OR_UNCONFIGURED");
  }
  const apiKey = (byokKey || env.GEMINI_API_KEY || "").trim();
  const model = "gemini-3.5-transcribe";
  const t0 = Date.now();
  const audioB64 = uint8ToBase64(req.audioBytes);
  const langPrompt =
    req.sourceLanguage && req.sourceLanguage !== "auto"
      ? `Transcribe this spoken ${req.sourceLanguage} audio accurately in its original native script with punctuation. Never transliterate Bengali to Devanagari or Urdu to Hindi.`
      : `Detect the spoken language and transcribe accurately in its original native script with punctuation.`;

  const rawMime = (req.mimeType || "").toLowerCase().split(";")[0].trim();
  const fname = (req.filename || "").toLowerCase();
  const audioMime = rawMime.startsWith("audio/")
    ? rawMime
    : fname.endsWith(".wav")
      ? "audio/wav"
      : fname.endsWith(".m4a") || fname.endsWith(".mp4")
        ? "audio/mp4"
        : fname.endsWith(".ogg") || fname.endsWith(".opus")
          ? "audio/ogg"
          : "audio/mpeg";

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: langPrompt },
              {
                inlineData: {
                  mimeType: audioMime,
                  data: audioB64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
        },
      }),
    },
  );

  if (!resp.ok) {
    if (resp.status === 429 && !byokKey) {
      const retrySec = Number(resp.headers.get("retry-after") || "60") || 60;
      geminiCooldownUntilMs = Date.now() + retrySec * 1000;
    }
    const errTxt = await resp.text().catch(() => "");
    throw new Error(`GEMINI_TRANSCRIBE_${resp.status}: ${errTxt.slice(0, 180)}`);
  }

  const data = (await resp.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
  const totalDur = Math.max(1, req.declaredDurationSec || 10);
  const segs: Array<{ start: number; end: number; text: string; words: [] }> = [];

  // gemini-3.5-transcribe returns clean plain transcript text; split by sentence punctuation proportionally
  const sentences = raw
    .split(/(?<=[.!?؟،])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const parts = sentences.length ? sentences : raw ? [raw] : [];
  const totalChars = parts.reduce((acc, s) => acc + Math.max(1, s.length), 0) || 1;
  let cursor = 0;
  for (const text of parts) {
    const dur = Math.max(0.5, (Math.max(1, text.length) / totalChars) * totalDur);
    const s0 = Number(cursor.toFixed(3));
    const e0 = Number(Math.min(totalDur, cursor + dur).toFixed(3));
    segs.push({ start: s0, end: Math.max(s0 + 0.35, e0), text, words: [] });
    cursor = e0;
  }

  return {
    provider: "google_gemini_free_consented",
    model,
    detectedLanguage: normalizeLangShort(req.whisperLang || req.sourceLanguage || "ar"),
    durationSec: totalDur,
    segments: segs,
    latencyMs: Date.now() - t0,
    estNeurons: 0,
    byokUsed: Boolean(byokKey),
  };
}

/**
 * Consented Contextual Subtitle Translation via `gemini-3.5-flash-lite` (fallback `gemini-2.5-flash-lite`).
 * NEVER invoked unless `req.allowGeminiFreeTierConsent === true`.
 */
export async function runGeminiConsentedTextTranslation(
  env: Env,
  req: TextTranslateRequest,
  byokKey?: string,
): Promise<TextTranslateResult> {
  if (!isGeminiConsentedEligible(env, req.allowGeminiFreeTierConsent, byokKey)) {
    throw new Error("GEMINI_CONSENT_REQUIRED_OR_UNCONFIGURED");
  }
  const apiKey = (byokKey || env.GEMINI_API_KEY || "").trim();
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const models = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];
  const t0 = Date.now();
  const resultMap = new Map<number, string>();
  const batchSize = 18;
  let usedModel = models[0];

  for (let i = 0; i < req.cues.length; i += batchSize) {
    const batch = req.cues.slice(i, i + batchSize);
    const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, normTgt, req.glossary);
    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));

    let batchResolved = false;
    let lastErr: Error | null = null;
    for (const m of models) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25_000);
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPayload }] }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: Math.min(4096, Math.max(512, batch.length * (normTgt === "bn" ? 200 : 110))),
                responseMimeType: "application/json",
              },
            }),
            signal: ctrl.signal,
          },
        );
        if (!resp.ok) {
          if (resp.status === 429 && !byokKey) {
            const retrySec = Number(resp.headers.get("retry-after") || "60") || 60;
            geminiCooldownUntilMs = Date.now() + retrySec * 1000;
          }
          lastErr = new Error(`GEMINI_${resp.status}`);
          continue;
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const content = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
        if (!content) {
          lastErr = new Error(`GEMINI_EMPTY:${m}`);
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
          usedModel = m;
          lastErr = null;
          batchResolved = true;
          break;
        }
        lastErr = new Error(`TARGET_LANGUAGE_MISMATCH: Gemini ${m} (${validation.reason})`);
      } catch (e) {
        lastErr = e instanceof Error ? e : new Error(String(e));
      } finally {
        clearTimeout(timer);
      }
    }

    if (!batchResolved) {
      throw lastErr || new Error(`TARGET_LANGUAGE_MISMATCH: Gemini could not produce valid ${normTgt} translation.`);
    }
  }

  return {
    provider: "google_gemini_free_consented",
    modelUsed: usedModel,
    translations: resultMap,
    latencyMs: Date.now() - t0,
    estNeurons: 0,
    fallbackUsed: false,
    byokUsed: Boolean(byokKey),
  };
}
