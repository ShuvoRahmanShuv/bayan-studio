/**
 * Bayan Studio v6 — Cloudflare Workers AI Provider (Zero Data Retention, 10,000 Free Neurons/day)
 *
 * Primary ASR: @cf/openai/whisper-large-v3-turbo (~46.63 Neurons/min, native words[] timestamps)
 * Fallback ASR: @cf/openai/whisper (if turbo hits transient outage)
 * Primary MT: @cf/meta/llama-4-scout-17b-16e-instruct (dialect-aware contextual JSON translation)
 * Fallback MT: @cf/meta/m2m100-1.2b
 */

import {
  type AsrRequest,
  type AsrResult,
  type Env,
  type ProviderHealthSnapshot,
  type TextTranslateRequest,
  type TextTranslateResult,
  type WordStamp,
  buildTranslationSystemPrompt,
  extractJsonArray,
  normalizeLangShort,
  normalizeTargetLang,
  parseNumberedLines,
  uint8ToBase64,
  validateTranslatedOutput,
} from "./types";

let cfCooldownUntilMs = 0;

export function getCloudflareHealth(env: Env, dailyNeuronsUsed: number, dailyBudget: number): ProviderHealthSnapshot {
  const now = Date.now();
  const inCooldown = cfCooldownUntilMs > now;
  const exhausted = dailyNeuronsUsed >= dailyBudget;
  return {
    id: "cloudflare_workers_ai",
    display_name: "Cloudflare Workers AI",
    configured: Boolean(env.AI),
    live_active: Boolean(env.AI) && !exhausted && !inCooldown,
    status: exhausted ? "quota_exhausted" : inCooldown ? "cooldown" : "ready",
    capabilities: {
      asr: true,
      direct_speech_to_english: false,
      contextual_text_translation: true,
      word_timestamps: true,
    },
    models: {
      asr: [
        env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo",
        env.FALLBACK_ASR_MODEL || "@cf/openai/whisper",
      ],
      text_translation: [
        env.PRIMARY_MT_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct",
        "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "@cf/mistralai/mistral-small-3.1-24b-instruct",
        env.FALLBACK_MT_MODEL || "@cf/meta/m2m100-1.2b",
      ],
    },
    privacy: {
      zero_data_retention: true,
      trains_on_free_tier_data: false,
      requires_training_consent: false,
      policy_summary: "Zero Data Retention on Cloudflare Workers AI; audio is discarded immediately after inference and never used for training.",
    },
    limits: {
      max_upload_bytes: Number(env.MAX_CHUNK_BYTES || String(4 * 1024 * 1024)),
      free_quota_summary: "10,000 Free Neurons/day (~125-160 audio min/day including contextual translation); hard-stopped on Free plan at 00:00 UTC.",
    },
    cooldown_until_iso: inCooldown ? new Date(cfCooldownUntilMs).toISOString() : null,
  };
}

export async function runCloudflareAsr(env: Env, req: AsrRequest): Promise<AsrResult> {
  const t0 = Date.now();
  const primaryModel = env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo";
  const fallbackModel = env.FALLBACK_ASR_MODEL || "@cf/openai/whisper";
  const audioB64 = uint8ToBase64(req.audioBytes);

  const buildInput = (model: string): Record<string, unknown> => {
    if (model === "@cf/openai/whisper") {
      // Legacy @cf/openai/whisper takes byte array or base64 depending on binding; base64 works on turbo, byte array on legacy
      return { audio: Array.from(req.audioBytes) };
    }
    const inp: Record<string, unknown> = { audio: audioB64, task: "transcribe" };
    if (req.whisperLang) inp.language = req.whisperLang;
    return inp;
  };

  let raw: unknown;
  let usedModel = primaryModel;
  let lastErr: unknown = null;

  // Try primary turbo model (2 attempts with 500ms jitter), then fallback to standard whisper
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      raw = await env.AI.run(primaryModel, buildInput(primaryModel));
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 500));
    }
  }

  if (lastErr) {
    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
    if (/429|quota|neuron|limit/i.test(msg)) {
      cfCooldownUntilMs = Date.now() + 60_000;
      throw lastErr;
    }
    // Non-quota transient failure on turbo -> try standard @cf/openai/whisper
    try {
      usedModel = fallbackModel;
      raw = await env.AI.run(fallbackModel, buildInput(fallbackModel));
      lastErr = null;
    } catch (fallbackErr) {
      cfCooldownUntilMs = Date.now() + 20_000;
      throw fallbackErr;
    }
  }

  const res = (raw || {}) as {
    text?: string;
    words?: Array<{ word?: string; start?: number; end?: number }>;
    segments?: Array<{
      start?: number;
      end?: number;
      text?: string;
      words?: Array<{ word?: string; start?: number; end?: number }>;
    }>;
    transcription_info?: { language?: string; duration?: number };
  };

  const segs = (res.segments || [])
    .filter((s) => typeof s.text === "string" && s.text.trim())
    .map((s) => {
      const sStart = Number((s.start ?? 0).toFixed(3));
      const sEnd = Number((s.end ?? sStart + 1).toFixed(3));
      const words: WordStamp[] = (s.words || [])
        .filter((w) => typeof w.word === "string" && w.word.trim())
        .map((w) => ({
          word: (w.word || "").trim(),
          start: Number((w.start ?? sStart).toFixed(3)),
          end: Number((w.end ?? w.start ?? sStart).toFixed(3)),
        }));
      return {
        start: sStart,
        end: Math.max(sStart + 0.25, sEnd),
        text: (s.text || "").trim(),
        words,
      };
    });

  if (!segs.length && res.text?.trim()) {
    const dur = Math.max(1, Number(res.transcription_info?.duration || req.declaredDurationSec || 3));
    const flatWords: WordStamp[] = (res.words || [])
      .filter((w) => typeof w.word === "string" && w.word.trim())
      .map((w) => ({
        word: (w.word || "").trim(),
        start: Number((w.start ?? 0).toFixed(3)),
        end: Number((w.end ?? w.start ?? 0).toFixed(3)),
      }));
    segs.push({
      start: 0,
      end: dur,
      text: res.text.trim(),
      words: flatWords,
    });
  }

  const detected = normalizeLangShort(res.transcription_info?.language || req.whisperLang || "ar");
  const durationSec = Math.max(
    Number(res.transcription_info?.duration || 0),
    segs.length ? segs[segs.length - 1].end : 0,
    req.declaredDurationSec || 0,
    1,
  );
  const estNeurons = Math.ceil((durationSec / 60) * 47);

  return {
    provider: "cloudflare_workers_ai",
    model: usedModel,
    detectedLanguage: detected,
    durationSec,
    segments: segs,
    latencyMs: Date.now() - t0,
    estNeurons,
  };
}

export async function runCloudflareTranslation(env: Env, req: TextTranslateRequest): Promise<TextTranslateResult> {
  const t0 = Date.now();
  const resultMap = new Map<number, string>();
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  if (!req.cues.length || normTgt === "none") {
    for (const c of req.cues) resultMap.set(c.id, c.text);
    return {
      provider: "passthrough",
      modelUsed: "passthrough",
      translations: resultMap,
      latencyMs: 0,
      estNeurons: 0,
      fallbackUsed: false,
    };
  }

  const primaryModel = env.PRIMARY_MT_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct";
  const multilingualPrimary = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const multilingualSecondary = "@cf/mistralai/mistral-small-3.1-24b-instruct";
  const fallbackModel = env.FALLBACK_MT_MODEL || "@cf/meta/m2m100-1.2b";
  // Empirically verified on live Cloudflare Workers AI:
  // - Llama 4 Scout does NOT support Bengali (returns English).
  // - M2M100-1.2b severely hallucinates on Arabic -> Bangla.
  // - Llama 3.3 70B FP8 Fast & Mistral Small 3.1 24B produce clean, accurate Bangladeshi Bangla.
  const nonScoutTarget = normTgt === "bn" || normTgt === "ur" || normTgt === "fa" || normTgt === "tr";
  const llmCandidates: string[] =
    req.preferredMtModel === fallbackModel
      ? []
      : req.preferredMtModel && req.preferredMtModel.startsWith("@cf/")
        ? nonScoutTarget && req.preferredMtModel === primaryModel
          ? [multilingualPrimary, multilingualSecondary]
          : [
              req.preferredMtModel,
              ...[multilingualPrimary, multilingualSecondary].filter((m) => m !== req.preferredMtModel),
            ]
        : nonScoutTarget
          ? [multilingualPrimary, multilingualSecondary]
          : [primaryModel, multilingualPrimary];

  const batchSize = 14;
  let usedModel = llmCandidates[0] || fallbackModel;
  let fallbackUsed = false;
  let estNeurons = 0;

  for (let startIdx = 0; startIdx < req.cues.length; startIdx += batchSize) {
    const batch = req.cues.slice(startIdx, startIdx + batchSize);
    const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, normTgt, req.glossary, req.previousContext);
    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));
    let batchOk = false;

    for (const candidateModel of llmCandidates) {
      try {
        const llmResp = (await env.AI.run(candidateModel, {
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPayload },
          ],
          temperature: 0.1,
          max_tokens: Math.min(3072, Math.max(384, batch.length * (normTgt === "bn" ? 180 : 100))),
        })) as {
          response?: unknown;
          choices?: Array<{ message?: { content?: unknown } }>;
        };

        const rawField = llmResp?.response ?? llmResp?.choices?.[0]?.message?.content ?? "";
        const content = typeof rawField === "string" ? rawField.trim() : JSON.stringify(rawField);
        estNeurons += Math.max(2, Math.ceil((userPayload.length + content.length) / 140));

        const batchMap = new Map<number, string>();
        const parsed = extractJsonArray(content);
        if (parsed && parsed.length > 0) {
          for (const item of parsed) {
            if (batch.some((b) => b.id === item.id) && item.translation) {
              batchMap.set(item.id, item.translation);
            }
          }
        }
        if (batchMap.size < batch.length) {
          const lineMap = parseNumberedLines(content, batch.map((b) => b.id));
          for (const [k, v] of lineMap.entries()) {
            if (!batchMap.has(k)) batchMap.set(k, v);
          }
        }
        if (batchMap.size === 0 && batch.length === 1 && content.length > 0 && !content.startsWith("{") && !content.startsWith("[")) {
          batchMap.set(batch[0].id, content.replace(/^["']|["']$/g, ""));
        }

        const validation = validateTranslatedOutput(batch, batchMap, normTgt, req.sourceLanguage);
        if (validation.valid) {
          for (const [k, v] of batchMap.entries()) resultMap.set(k, v);
          usedModel = candidateModel;
          if (candidateModel !== primaryModel && !nonScoutTarget) fallbackUsed = true;
          batchOk = true;
          break;
        }
      } catch {
        /* try next candidate or M2M100 */
      }
    }

    // Fallback to @cf/meta/m2m100-1.2b for missing cues ONLY for non-Bangla targets
    // (empirically M2M100-1.2b hallucinates on Arabic->Bangla, so Bangla fails cleanly for router failover instead).
    const missing = batch.filter((b) => !resultMap.has(b.id));
    if (!batchOk || missing.length > 0) {
      if (normTgt === "bn" && req.preferredMtModel !== fallbackModel) {
        throw new Error(
          `TARGET_LANGUAGE_MISMATCH: Cloudflare Workers AI multilingual LLMs could not produce valid Bangla (বাংলা) output.`,
        );
      }
      const m2mSrc = normalizeLangShort(req.sourceLanguage).slice(0, 2);
      const m2mMap = new Map<number, string>();
      for (const cue of missing) {
        try {
          const mtResp = (await env.AI.run(fallbackModel, {
            text: cue.text,
            source_lang: m2mSrc === "au" || m2mSrc === "auto" ? "ar" : m2mSrc,
            target_lang: normTgt,
          })) as { translated_text?: string };
          const tr = (mtResp?.translated_text || "").trim();
          if (tr) m2mMap.set(cue.id, tr);
          estNeurons += 1;
        } catch {
          /* tracked by validation below */
        }
      }
      const m2mCheck = validateTranslatedOutput(missing, m2mMap, normTgt, req.sourceLanguage);
      if (!m2mCheck.valid) {
        throw new Error(
          `TARGET_LANGUAGE_MISMATCH: Cloudflare Workers AI could not produce valid ${normTgt} translation (${m2mCheck.reason}).`,
        );
      }
      for (const [k, v] of m2mMap.entries()) resultMap.set(k, v);
      if (!batchOk) {
        usedModel = fallbackModel;
        fallbackUsed = true;
      }
    }
  }

  return {
    provider: "cloudflare_workers_ai",
    modelUsed: usedModel,
    translations: resultMap,
    latencyMs: Date.now() - t0,
    estNeurons,
    fallbackUsed,
  };
}
