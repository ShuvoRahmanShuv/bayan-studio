/**
 * Bayan Studio v6 — Optional Opt-In Google Gemini Free-Tier Text Translation Provider
 *
 * STRICT PRIVACY GUARDRAIL:
 * Google's Gemini API Free Tier terms permit Google to review submitted content and use it to
 * improve/train Google products (outside EEA/UK). Therefore:
 * 1. NEVER sends user audio to Gemini Free Tier.
 * 2. NEVER selected by default.
 * 3. Eligible ONLY for text-only contextual subtitle translation when BOTH:
 *    - Server-side `GEMINI_API_KEY` secret is configured, AND
 *    - Client explicitly passes `allowGeminiFreeTierConsent === true`.
 */

import {
  type Env,
  type ProviderHealthSnapshot,
  type TextTranslateRequest,
  type TextTranslateResult,
  buildTranslationSystemPrompt,
  extractJsonArray,
  parseNumberedLines,
} from "./types";

let geminiCooldownUntilMs = 0;

export function getGeminiHealth(env: Env): ProviderHealthSnapshot {
  const configured = Boolean(env.GEMINI_API_KEY);
  const inCooldown = geminiCooldownUntilMs > Date.now();
  return {
    id: "google_gemini_free_consented",
    display_name: "Google Gemini Free (Opt-In Text Only)",
    configured,
    live_active: false, // Never active by default; opt-in only per request
    status: !configured ? "standby_unconfigured" : inCooldown ? "cooldown" : "opt_in_only",
    capabilities: {
      asr: false, // Intentionally disabled on free tier to protect user audio privacy
      direct_speech_to_english: false,
      contextual_text_translation: true,
      word_timestamps: false,
    },
    models: {
      text_translation: ["gemini-2.5-flash"],
    },
    privacy: {
      zero_data_retention: false,
      trains_on_free_tier_data: true,
      requires_training_consent: true,
      policy_summary:
        "Google Gemini Free Tier may use inputs/outputs to improve Google products outside EEA/UK. Audio is NEVER sent; text translation requires explicit user opt-in.",
    },
    limits: {
      max_upload_bytes: 0,
      free_quota_summary: "Free per-project RPM/TPM/RPD limits resetting midnight PT (text translation opt-in only).",
    },
    cooldown_until_iso: inCooldown ? new Date(geminiCooldownUntilMs).toISOString() : null,
  };
}

export function isGeminiConsentedEligible(env: Env, req: TextTranslateRequest): boolean {
  return Boolean(env.GEMINI_API_KEY) && req.allowGeminiFreeTierConsent === true && Date.now() >= geminiCooldownUntilMs;
}

export async function runGeminiConsentedTextTranslation(env: Env, req: TextTranslateRequest): Promise<TextTranslateResult> {
  if (!isGeminiConsentedEligible(env, req)) {
    throw new Error("GEMINI_CONSENT_REQUIRED_OR_UNCONFIGURED");
  }
  const apiKey = env.GEMINI_API_KEY!;
  const model = "gemini-2.5-flash";
  const t0 = Date.now();
  const resultMap = new Map<number, string>();
  const batchSize = 20;

  for (let i = 0; i < req.cues.length; i += batchSize) {
    const batch = req.cues.slice(i, i + batchSize);
    const systemPrompt = buildTranslationSystemPrompt(req.sourceLanguage, req.targetLanguage, req.glossary);
    const userPayload = JSON.stringify(batch.map((b) => ({ id: b.id, text: b.text })));

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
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
            responseMimeType: "application/json",
          },
        }),
      },
    );

    if (!resp.ok) {
      if (resp.status === 429) {
        const retrySec = Number(resp.headers.get("retry-after") || "60") || 60;
        geminiCooldownUntilMs = Date.now() + retrySec * 1000;
      }
      throw new Error(`GEMINI_${resp.status}`);
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
    const parsed = extractJsonArray(content);
    if (parsed) {
      for (const item of parsed) {
        if (batch.some((b) => b.id === item.id) && item.translation) {
          resultMap.set(item.id, item.translation);
        }
      }
    }
    if (resultMap.size < batch.length) {
      const lines = parseNumberedLines(content, batch.map((b) => b.id));
      for (const [k, v] of lines.entries()) {
        if (!resultMap.has(k)) resultMap.set(k, v);
      }
    }
  }

  return {
    provider: "google_gemini_free_consented",
    modelUsed: model,
    translations: resultMap,
    latencyMs: Date.now() - t0,
    estNeurons: 0,
    fallbackUsed: false,
  };
}
