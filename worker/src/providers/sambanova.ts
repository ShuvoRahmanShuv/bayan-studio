/**
 * Bayan Studio V9.0.0 — SambaNova Cloud Free Tier Provider (STRICTLY EXPERIMENTAL / BENCHMARK ONLY)
 *
 * Verified official policy (2026-12-22):
 * "All SambaCloud models are Preview models: they are intended for evaluation purposes and developer
 * experimentation only, and should not be used in production environments."
 *
 * Free Tier verified limits (no payment card linked):
 * - `gpt-oss-120b`: 20 RPM, 20 RPD, 200,000 TPD, 128k context
 * - `gemma-4-31B-it`: 20 RPM, 20 RPD, 200,000 TPD, 128k context
 *
 * ROUTING GUARDRAIL: NEVER used in automatic (`auto`) production customer routing.
 * Only accessible when explicitly selected for developer benchmarking / experimentation.
 */

import {
  type Env,
  type ProviderHealthSnapshot,
  type TextTranslateRequest,
  type TextTranslateResult,
  buildTranslationSystemPrompt,
  extractJsonArray,
  normalizeTargetLang,
  parseNumberedLines,
  validateTranslatedOutput,
} from "./types";

let sambaCooldownUntilMs = 0;

export function getSambaNovaHealth(env: Env): ProviderHealthSnapshot {
  const configured = Boolean(env.SAMBANOVA_API_KEY?.trim());
  const inCooldown = sambaCooldownUntilMs > Date.now();
  return {
    id: "sambanova_preview_bench",
    display_name: "SambaNova Cloud (Preview Benchmark Only)",
    configured,
    live_active: configured && !inCooldown,
    status: !configured ? "standby_unconfigured" : inCooldown ? "cooldown" : "opt_in_only",
    capabilities: {
      asr: false,
      direct_speech_to_english: false,
      contextual_text_translation: true,
      word_timestamps: false,
    },
    models: {
      text_translation: ["gpt-oss-120b", "gemma-4-31B-it"],
    },
    privacy: {
      zero_data_retention: false,
      trains_on_free_tier_data: false,
      requires_training_consent: true,
      policy_summary: "Preview / evaluation-only Free Tier (no card attached). Excluded from production customer auto-routing; for benchmarking & experimentation only.",
    },
    limits: {
      max_upload_bytes: 0,
      free_quota_summary: "20 RPM, 20 RPD, 200,000 TPD per Free Tier preview model (128K context).",
    },
    cooldown_until_iso: inCooldown ? new Date(sambaCooldownUntilMs).toISOString() : null,
  };
}

export async function runSambaNovaBenchmarkTranslation(
  env: Env,
  req: TextTranslateRequest,
): Promise<TextTranslateResult> {
  const apiKey = (env.SAMBANOVA_API_KEY || "").trim();
  if (!apiKey) throw new Error("SAMBANOVA_UNCONFIGURED");
  if (Date.now() < sambaCooldownUntilMs) throw new Error("SAMBANOVA_COOLDOWN");

  const t0 = Date.now();
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const resultMap = new Map<number, string>();
  const model = req.preferredMtModel === "gemma-4-31B-it" ? "gemma-4-31B-it" : "gpt-oss-120b";
  const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, normTgt, req.glossary, req.previousContext);
  const userPayload = JSON.stringify(req.cues.map((c) => ({ id: c.id, text: c.text })));

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const resp = await fetch("https://api.sambanova.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPayload },
        ],
        temperature: 0.1,
        max_tokens: Math.min(3072, Math.max(512, req.cues.length * 140)),
      }),
      signal: ctrl.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      if (resp.status === 429) sambaCooldownUntilMs = Date.now() + 90_000;
      throw new Error(`SAMBANOVA_${resp.status}: ${text.slice(0, 220)}`);
    }
    const parsed = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }> };
    const content = String(parsed.choices?.[0]?.message?.content || "").trim();
    const batchMap = new Map<number, string>();
    const arr = extractJsonArray(content);
    if (arr && arr.length > 0) {
      for (const item of arr) {
        if (req.cues.some((c) => c.id === item.id) && item.translation) {
          batchMap.set(item.id, item.translation.trim());
        }
      }
    }
    if (batchMap.size < req.cues.length) {
      const lines = parseNumberedLines(content, req.cues.map((c) => c.id));
      for (const [id, val] of lines.entries()) {
        if (!batchMap.has(id) && val.trim()) {
          batchMap.set(id, val.trim());
        }
      }
    }
    const validation = validateTranslatedOutput(req.cues, batchMap, normTgt, req.sourceLanguage);
    if (validation.valid) {
      for (const [k, v] of batchMap.entries()) resultMap.set(k, v);
    }
    return {
      provider: "sambanova_preview_bench",
      modelUsed: model,
      translations: resultMap,
      latencyMs: Date.now() - t0,
      estNeurons: 0,
      fallbackUsed: false,
    };
  } finally {
    clearTimeout(timer);
  }
}
