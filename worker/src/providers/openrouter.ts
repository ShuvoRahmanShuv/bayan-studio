/**
 * Bayan Studio v6 — OpenRouter Free Models Adapter (Text-Only Contextual Translation)
 *
 * Official OpenRouter Free Tier constraints respected strictly:
 * - Unfunded free accounts: 50 requests/day (reset 00:00 UTC) and 20 requests/minute across all `:free` models.
 * - Text-only contextual subtitle translation (NEVER audio transcription).
 * - Tries NVIDIA Nemotron free model (`nvidia/nemotron-3-nano-30b-a3b:free`) -> falls back to `openrouter/free`.
 * - Privacy guardrail: Community-hosted free endpoints on OpenRouter may log/train on prompts, so OpenRouter Free
 *   is strictly opt-in alongside explicit non-sensitive consent (or user's personal BYOK key).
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

const OPENROUTER_DAILY_FREE_GUARD_REQ = 45; // Safety margin under OpenRouter's 50 req/day free cap
const OPENROUTER_RPM_LIMIT = 18; // Safety margin under 20 req/min free cap

/**
 * Strict Free-Only Model Allowlist — ZERO paid models permitted under any circumstance.
 * Every candidate must either be OpenRouter's free meta-router (`openrouter/free`)
 * or carry the explicit `:free` variant suffix.
 */
const FREE_OPENROUTER_ALLOWLIST = [
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-26b-a4b-it:free",
] as const;

export function assertStrictlyFreeOpenRouterModel(modelId: string): void {
  const isFree = modelId === "openrouter/free" || modelId.endsWith(":free");
  if (!isFree) {
    throw new Error(`OPENROUTER_PAID_MODEL_BLOCKED: Refused non-free model "${modelId}".`);
  }
}

let openRouterCooldownUntilMs = 0;
const recentMinuteTimestamps: number[] = [];

function checkRpmWindow(): boolean {
  const cutoff = Date.now() - 60_000;
  while (recentMinuteTimestamps.length && recentMinuteTimestamps[0] < cutoff) {
    recentMinuteTimestamps.shift();
  }
  return recentMinuteTimestamps.length < OPENROUTER_RPM_LIMIT;
}

export function getOpenRouterHealth(env: Env, openRouterDailyReqs: number): ProviderHealthSnapshot {
  const configured = Boolean(env.OPENROUTER_API_KEY?.trim());
  const inCooldown = openRouterCooldownUntilMs > Date.now();
  const exhausted = openRouterDailyReqs >= OPENROUTER_DAILY_FREE_GUARD_REQ;

  return {
    id: "openrouter_free_text",
    display_name: "OpenRouter Free Models (Opt-In Text Only)",
    configured,
    live_active: false, // Opt-in text-only fallback; never default ZDR
    status: !configured
      ? "standby_unconfigured"
      : exhausted
        ? "quota_exhausted"
        : inCooldown
          ? "cooldown"
          : "opt_in_only",
    capabilities: {
      asr: false, // Text-only contextual translation — never audio transcription
      direct_speech_to_english: false,
      contextual_text_translation: true,
      word_timestamps: false,
    },
    models: {
      text_translation: [...FREE_OPENROUTER_ALLOWLIST],
    },
    privacy: {
      zero_data_retention: false,
      trains_on_free_tier_data: true,
      requires_training_consent: true,
      policy_summary:
        "Free `:free` community endpoints on OpenRouter may log prompts/completions. Audio is NEVER sent; text-only translation requires explicit opt-in or personal BYOK key.",
    },
    limits: {
      max_upload_bytes: 0,
      free_quota_summary: "50 requests/day (00:00 UTC reset) & 20 requests/min on unfunded free accounts (text-only).",
    },
    cooldown_until_iso: inCooldown ? new Date(openRouterCooldownUntilMs).toISOString() : null,
  };
}

export function isOpenRouterEligible(
  env: Env,
  req: TextTranslateRequest,
  openRouterDailyReqs: number,
  byokKey?: string,
): boolean {
  const key = (byokKey || env.OPENROUTER_API_KEY || "").trim();
  if (!key) return false;
  // Require explicit opt-in consent when using shared free tier (or user supplied their own personal key)
  if (!byokKey && req.allowOpenRouterFreeConsent !== true && req.allowGeminiFreeTierConsent !== true) return false;
  if (!byokKey && openRouterDailyReqs >= OPENROUTER_DAILY_FREE_GUARD_REQ) return false;
  if (!byokKey && Date.now() < openRouterCooldownUntilMs) return false;
  if (!byokKey && !checkRpmWindow()) return false;
  return true;
}

export async function runOpenRouterFreeTextTranslation(
  env: Env,
  req: TextTranslateRequest,
  byokKey?: string,
): Promise<TextTranslateResult> {
  const key = (byokKey || env.OPENROUTER_API_KEY || "").trim();
  if (!key) throw new Error("OPENROUTER_UNCONFIGURED");

  const t0 = Date.now();
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const requestedOr = req.preferredMtModel?.trim();
  const allowlistArr: string[] = [...FREE_OPENROUTER_ALLOWLIST];
  if (requestedOr) {
    assertStrictlyFreeOpenRouterModel(requestedOr);
  }
  const candidates =
    requestedOr && allowlistArr.includes(requestedOr)
      ? [requestedOr, ...allowlistArr.filter((m) => m !== requestedOr)]
      : allowlistArr;
  const resultMap = new Map<number, string>();
  const batchSize = 14;
  let usedModel: string = candidates[0];

  for (let i = 0; i < req.cues.length; i += batchSize) {
    const batch = req.cues.slice(i, i + batchSize);
    const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, normTgt, req.glossary);
    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));

    let batchResolved = false;
    let lastErr: Error | null = null;

    for (const modelId of candidates) {
      assertStrictlyFreeOpenRouterModel(modelId);
      if (!byokKey) recentMinuteTimestamps.push(Date.now());
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 18_000);
      try {
        const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://bayan-studio.pages.dev",
            "X-Title": "Bayan Studio",
          },
          body: JSON.stringify({
            model: modelId,
            temperature: 0.1,
            max_tokens: Math.min(3072, Math.max(1024, batch.length * (normTgt === "bn" ? 200 : 160))),
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPayload },
            ],
          }),
          signal: ctrl.signal,
        });

        if (!resp.ok) {
          lastErr = new Error(`OPENROUTER_${resp.status}`);
          continue;
        }
        const data = (await resp.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: string } }>;
        };
        const candidateText = (data?.choices?.[0]?.message?.content || "").trim();
        if (!candidateText) {
          lastErr = new Error(`OPENROUTER_EMPTY:${modelId}`);
          continue;
        }

        const batchMap = new Map<number, string>();
        const candidateParsed = extractJsonArray(candidateText);
        if (candidateParsed) {
          for (const item of candidateParsed) {
            if (batch.some((b) => b.id === item.id) && item.translation) {
              batchMap.set(item.id, item.translation);
            }
          }
        }
        if (batchMap.size < batch.length) {
          const lines = parseNumberedLines(candidateText, batch.map((b) => b.id));
          for (const [k, v] of lines.entries()) {
            if (!batchMap.has(k)) batchMap.set(k, v);
          }
        }

        const validation = validateTranslatedOutput(batch, batchMap, normTgt, req.sourceLanguage);
        if (validation.valid) {
          for (const [k, v] of batchMap.entries()) resultMap.set(k, v);
          usedModel = data?.model || modelId;
          lastErr = null;
          batchResolved = true;
          break;
        }
        lastErr = new Error(`TARGET_LANGUAGE_MISMATCH: OpenRouter ${data?.model || modelId} (${validation.reason})`);
      } catch (e) {
        lastErr = e instanceof Error ? e : new Error(String(e));
      } finally {
        clearTimeout(timer);
      }
    }

    if (!batchResolved) {
      if (!byokKey && lastErr?.message.includes("429")) {
        openRouterCooldownUntilMs = Date.now() + 90_000;
      }
      throw lastErr || new Error(`TARGET_LANGUAGE_MISMATCH: OpenRouter Free could not produce valid ${normTgt} translation.`);
    }
  }

  return {
    provider: "openrouter_free_text",
    modelUsed: usedModel,
    translations: resultMap,
    latencyMs: Date.now() - t0,
    estNeurons: 0,
    fallbackUsed: false,
    byokUsed: Boolean(byokKey),
  };
}
