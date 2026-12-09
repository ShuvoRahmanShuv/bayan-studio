/**
 * Bayan Studio v6 — Modular Multi-Provider AI Routing Engine
 *
 * Evaluates provider configuration, live cooldowns, free daily quota headroom, file size limits,
 * model capabilities, and user privacy requirements before choosing the optimal legitimate free route:
 *
 * 1. Speech Recognition (ASR):
 *    - Primary candidate: Groq Speech API (`whisper-large-v3-turbo`) when `GROQ_API_KEY` is configured,
 *      healthy, <= 24 MB, and within Groq's free daily audio allowance.
 *    - Active default / automatic failover: Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo`
 *      -> `@cf/openai/whisper`) with Zero Data Retention within 9,200 / 10,000 Free Neurons/day.
 *
 * 2. Contextual Subtitle Translation (Timestamp-Locked):
 *    - Primary: Cloudflare Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct` -> `@cf/meta/m2m100-1.2b`),
 *      or Groq (`llama-3.3-70b-versatile`) when Cloudflare daily Neurons exceed 80% and Groq is configured.
 *    - Optional strictly opt-in fallback: Google Gemini Free (`gemini-2.5-flash`, text-only, NEVER audio)
 *      ONLY if `GEMINI_API_KEY` is set AND the user explicitly opts in to Google Free Tier training terms.
 *
 * Never triggers paid fallbacks, never sends duplicate parallel calls, and always returns transparent
 * user-friendly status codes.
 */

import { getCloudflareHealth, runCloudflareAsr, runCloudflareTranslation } from "./cloudflareAi";
import { getGeminiHealth, isGeminiConsentedEligible, runGeminiConsentedTextTranslation } from "./gemini";
import {
  getGroqHealth,
  isGroqEligible,
  runGroqAsr,
  runGroqContextualTranslation,
} from "./groq";
import type {
  AsrRequest,
  AsrResult,
  Env,
  ProviderHealthSnapshot,
  TextTranslateRequest,
  TextTranslateResult,
  UserFriendlyStatus,
} from "./types";

export interface QuotaBudgetContext {
  cloudflareNeuronsUsed: number;
  cloudflareNeuronBudget: number;
  groqAudioSecUsed: number;
  groqAudioSecBudget: number;
}

export interface RoutedAsrOutcome {
  asr: AsrResult;
  fallbackUsed: boolean;
  routeReason: string;
  userStatus: UserFriendlyStatus;
}

export interface RoutedTranslationOutcome {
  result: TextTranslateResult;
  routeReason: string;
}

export function getAllProviderHealth(env: Env, q: QuotaBudgetContext): ProviderHealthSnapshot[] {
  return [
    getGroqHealth(env, q.groqAudioSecUsed, q.groqAudioSecBudget),
    getCloudflareHealth(env, q.cloudflareNeuronsUsed, q.cloudflareNeuronBudget),
    getGeminiHealth(env),
  ];
}

export function computeOverallUserStatus(
  env: Env,
  q: QuotaBudgetContext,
): { status: UserFriendlyStatus; activeAsrProvider: string; message: string } {
  const groqReady = isGroqEligible(env, 1024, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const cfReady = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;

  if (groqReady) {
    return {
      status: "cloud_ai_ready",
      activeAsrProvider: "groq_speech_api",
      message: "Cloud AI ready (high-speed hosted Whisper active with automatic Zero-Data-Retention failover).",
    };
  }
  if (cfReady) {
    const usingAlt = Boolean(env.GROQ_API_KEY);
    return {
      status: usingAlt ? "alternative_provider_active" : "cloud_ai_ready",
      activeAsrProvider: "cloudflare_workers_ai",
      message: usingAlt
        ? "Alternative provider active (Cloudflare Workers AI Zero Data Retention handling speech cleanly)."
        : "Cloud AI ready (Cloudflare Workers AI Whisper Large v3 Turbo · Zero Data Retention · 0 MB Device RAM).",
    };
  }
  return {
    status: "daily_free_capacity_exhausted",
    activeAsrProvider: "none",
    message: "Daily free Cloud AI capacity is temporarily exhausted. Resets at 00:00 UTC (Local Desktop fallback remains available on PC).",
  };
}

export async function routeAsrRequest(
  env: Env,
  req: AsrRequest,
  q: QuotaBudgetContext,
): Promise<RoutedAsrOutcome> {
  const groqCanRun = isGroqEligible(env, req.audioBytes.byteLength, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const cfCanRun = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;

  if (!groqCanRun && !cfCanRun) {
    throw new Error("QUOTA_EXHAUSTED: All configured free cloud ASR providers have reached daily free capacity.");
  }

  let fallbackUsed = false;
  let primaryFailureReason = "";

  // Route 1: Groq Speech API (Primary candidate when GROQ_API_KEY is configured and within free limits)
  if (groqCanRun) {
    try {
      const asr = await runGroqAsr(env, req, "whisper-large-v3-turbo");
      return {
        asr,
        fallbackUsed: false,
        routeReason: "Primary route: Groq whisper-large-v3-turbo (within free audio quota and 25 MB cap).",
        userStatus: "cloud_ai_ready",
      };
    } catch (err) {
      primaryFailureReason = err instanceof Error ? err.message : String(err);
      fallbackUsed = true;
      if (!cfCanRun) throw err;
    }
  }

  // Route 2: Cloudflare Workers AI (Live Zero Data Retention default & automatic failover)
  const asr = await runCloudflareAsr(env, req);
  const usedLegacyFallbackModel = asr.model !== (env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo");
  const isAlt = fallbackUsed || usedLegacyFallbackModel;
  return {
    asr,
    fallbackUsed: isAlt,
    routeReason: fallbackUsed
      ? `Automatic failover to Cloudflare Workers AI (${asr.model}) after primary error: ${primaryFailureReason.slice(0, 80)}`
      : usedLegacyFallbackModel
        ? `Cloudflare Workers AI fallback model (${asr.model}) used after transient turbo error.`
        : `Active Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
    userStatus: isAlt ? "alternative_provider_active" : "cloud_ai_ready",
  };
}

export async function routeTextTranslation(
  env: Env,
  req: TextTranslateRequest,
  q: QuotaBudgetContext,
): Promise<RoutedTranslationOutcome> {
  if (!req.cues.length || req.targetLanguage === "none") {
    const pass = new Map<number, string>();
    for (const c of req.cues) pass.set(c.id, c.text);
    return {
      result: {
        provider: "passthrough",
        modelUsed: "passthrough",
        translations: pass,
        latencyMs: 0,
        estNeurons: 0,
        fallbackUsed: false,
      },
      routeReason: "Source and target languages match; passthrough.",
    };
  }

  const cfBudgetPct = q.cloudflareNeuronBudget > 0 ? q.cloudflareNeuronsUsed / q.cloudflareNeuronBudget : 1;
  const cfCanRun = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const groqCanRun = isGroqEligible(env, 1024, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const geminiConsented = isGeminiConsentedEligible(env, req);

  // If Cloudflare Neurons > 80% used and Groq key is configured, offload text translation to Groq first to conserve Cloudflare ASR Neurons
  if (cfBudgetPct >= 0.8 && groqCanRun) {
    try {
      const res = await runGroqContextualTranslation(env, req);
      if (res.translations.size >= Math.ceil(req.cues.length * 0.7)) {
        return {
          result: res,
          routeReason: "Groq contextual translation selected to preserve remaining Cloudflare daily ASR Neurons.",
        };
      }
    } catch {
      /* fall through to Cloudflare or consented Gemini */
    }
  }

  // Primary Zero-Data-Retention contextual translation: Cloudflare Workers AI Llama-4-Scout -> M2M100
  if (cfCanRun) {
    const res = await runCloudflareTranslation(env, req);
    return {
      result: res,
      routeReason: res.fallbackUsed
        ? `Cloudflare Workers AI translation fallback (${res.modelUsed}).`
        : `Cloudflare Workers AI contextual dialect translation (${res.modelUsed}).`,
    };
  }

  // Secondary: Groq contextual translation if configured
  if (groqCanRun) {
    const res = await runGroqContextualTranslation(env, req);
    return {
      result: { ...res, fallbackUsed: true },
      routeReason: "Alternative provider active: Groq contextual translation (Cloudflare daily Neuron cap reached).",
    };
  }

  // Tertiary (STRICTLY opt-in text-only): Google Gemini Free Tier ONLY with explicit user training-data consent
  if (geminiConsented) {
    const res = await runGeminiConsentedTextTranslation(env, req);
    return {
      result: { ...res, fallbackUsed: true },
      routeReason: "Opt-in consented text-only translation via Google Gemini Free Tier.",
    };
  }

  throw new Error("QUOTA_EXHAUSTED: No free translation provider currently has remaining daily capacity.");
}
