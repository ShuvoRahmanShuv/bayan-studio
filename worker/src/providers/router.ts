/**
 * Bayan Studio v6.1 — Expanded Modular Multi-Provider AI Routing Engine + Optional BYOK
 *
 * Evaluates optional personal BYOK keys (session-only, never stored/logged on server),
 * provider configuration, live cooldowns, daily/monthly free quota headroom, file/format limits,
 * model capabilities, and strict user privacy consent before selecting the optimal $0 route:
 *
 * 1. Speech Recognition (ASR):
 *    - Priority 0 (Optional BYOK): User's personal Groq -> Azure Speech (WAV/OGG <=60s) -> Consented Gemini 3.5 Transcribe.
 *    - Priority 1 (Shared Primary): Groq Speech API (`whisper-large-v3-turbo`) when `GROQ_API_KEY` is configured,
 *      healthy, <= 24 MB, and within Groq's free daily audio allowance.
 *    - Priority 2 (Shared Secondary / Active Default): Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo`
 *      -> `@cf/openai/whisper`) with Zero Data Retention within 9,200 / 10,000 Free Neurons/day.
 *      (Explicitly NEVER routes non-English audio to `@cf/deepgram/nova-3`, which benchmarked 100%-258% WER on non-English.)
 *    - Priority 3 (Shared Tertiary Monthly Recurring): Microsoft Azure AI Speech F0 (`<= 60 s` PCM WAV/OGG,
 *      4.58 hrs/mo protective cap under F0's 5 hrs/mo real-time limit).
 *    - Priority 4 (Optional Consented Fallback): Google Gemini `gemini-3.5-transcribe` ONLY when `GEMINI_API_KEY`
 *      is configured AND the user explicitly opts into Google Free Tier terms.
 *
 * 2. Contextual Subtitle Translation (Timestamp-Locked):
 *    - Priority 0 (Optional BYOK): User's personal Groq -> Consented Gemini 3.5 Flash-Lite -> OpenRouter.
 *    - Priority 1 (Shared ZDR): Cloudflare Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct` -> `@cf/meta/m2m100-1.2b`),
 *      or Groq (`llama-3.3-70b-versatile`) when Cloudflare daily Neurons exceed 80%.
 *    - Priority 2 (Optional Consented Text-Only Fallbacks): Google Gemini `gemini-3.5-flash-lite` ->
 *      OpenRouter Free (`nvidia/nemotron-3-nano-30b-a3b:free` -> `openrouter/free`, 45/50 RPD & 18/20 RPM guards).
 *
 * Never triggers paid fallbacks, never rotates multiple accounts, and never hides provider failures.
 */

import { getAzureSpeechHealth, isAzureSpeechEligible, runAzureSpeechF0Asr } from "./azureSpeech";
import { getCloudflareHealth, runCloudflareAsr, runCloudflareTranslation } from "./cloudflareAi";
import {
  getGeminiHealth,
  isGeminiConsentedEligible,
  runGeminiConsentedTextTranslation,
  runGeminiConsentedTranscribe,
} from "./gemini";
import {
  getGroqHealth,
  isGroqEligible,
  runGroqAsr,
  runGroqContextualTranslation,
  runGroqDirectSpeechToEnglish,
} from "./groq";
import { getOpenRouterHealth, isOpenRouterEligible, runOpenRouterFreeTextTranslation } from "./openrouter";
import type {
  AsrRequest,
  AsrResult,
  ByokCredentials,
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
  azureMonthlyAudioSecUsed: number;
  azureMonthlyAudioSecBudget: number;
  openRouterDailyReqs: number;
  openRouterDailyReqBudget: number;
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
    getAzureSpeechHealth(env, q.azureMonthlyAudioSecUsed, q.azureMonthlyAudioSecBudget),
    getGeminiHealth(env),
    getOpenRouterHealth(env, q.openRouterDailyReqs),
  ];
}

export function computeOverallUserStatus(
  env: Env,
  q: QuotaBudgetContext,
): { status: UserFriendlyStatus; activeAsrProvider: string; message: string } {
  const groqReady = isGroqEligible(env, 1024, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const cfReady = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const azureReady =
    Boolean(env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION) &&
    q.azureMonthlyAudioSecUsed < q.azureMonthlyAudioSecBudget;

  if (groqReady) {
    return {
      status: "cloud_ai_ready",
      activeAsrProvider: "groq_speech_api",
      message: "Cloud AI ready (Groq hosted Whisper active with automatic Zero-Data-Retention failover).",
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
  if (azureReady) {
    return {
      status: "alternative_provider_active",
      activeAsrProvider: "azure_speech_f0",
      message: "Alternative monthly free provider active (Microsoft Azure AI Speech F0 real-time WAV/OGG <= 60s).",
    };
  }
  return {
    status: "daily_free_capacity_exhausted",
    activeAsrProvider: "none",
    message:
      "Daily free Cloud AI capacity is temporarily exhausted. Resets at 00:00 UTC (optional personal API key mode or Local Desktop mode remains available).",
  };
}

export async function routeAsrRequest(
  env: Env,
  req: AsrRequest,
  q: QuotaBudgetContext,
  byok?: ByokCredentials,
): Promise<RoutedAsrOutcome> {
  // Priority 0: Optional Personal API Key Mode (BYOK — explicit opt-in, user's own quotas & data terms)
  if (byok?.groqApiKey) {
    const asr = await runGroqAsr(env, req, "whisper-large-v3-turbo", byok.groqApiKey);
    return {
      asr,
      fallbackUsed: false,
      routeReason: "Personal BYOK route: Groq whisper-large-v3-turbo (user-supplied key; never saved or logged).",
      userStatus: "cloud_ai_ready",
    };
  }
  if (
    byok?.azureSpeechKey &&
    byok?.azureSpeechRegion &&
    isAzureSpeechEligible(env, req, 0, byok.azureSpeechKey, byok.azureSpeechRegion)
  ) {
    const asr = await runAzureSpeechF0Asr(env, req, byok.azureSpeechKey, byok.azureSpeechRegion);
    return {
      asr,
      fallbackUsed: false,
      routeReason: "Personal BYOK route: Microsoft Azure AI Speech real-time REST (user-supplied key; never saved or logged).",
      userStatus: "cloud_ai_ready",
    };
  }
  if (byok?.geminiApiKey && req.allowGeminiFreeTierConsent === true) {
    const asr = await runGeminiConsentedTranscribe(env, req, true, byok.geminiApiKey);
    return {
      asr,
      fallbackUsed: false,
      routeReason: "Personal BYOK route: Google Gemini 3.5 Transcribe with explicit consent (user-supplied key; never saved or logged).",
      userStatus: "cloud_ai_ready",
    };
  }

  // Shared free provider routing
  const groqCanRun = isGroqEligible(env, req.audioBytes.byteLength, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const cfCanRun = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const azureCanRun = isAzureSpeechEligible(env, req, q.azureMonthlyAudioSecUsed);
  const geminiCanRun = isGeminiConsentedEligible(env, req.allowGeminiFreeTierConsent);

  if (!groqCanRun && !cfCanRun && !azureCanRun && !geminiCanRun) {
    throw new Error("QUOTA_EXHAUSTED: All configured free cloud ASR providers have reached free capacity.");
  }

  // Explicit consented/allowlisted provider validation selection (never bypasses consent or free caps)
  if (req.preferredAsrProvider === "gemini") {
    if (!geminiCanRun) {
      throw new Error("GEMINI_CONSENT_REQUIRED_OR_UNCONFIGURED: Gemini requires explicit free-tier consent and configured key.");
    }
    const asr = await runGeminiConsentedTranscribe(env, req, true);
    return {
      asr,
      fallbackUsed: false,
      routeReason: "Explicit consented route: Google Gemini 3.5 Transcribe.",
      userStatus: "cloud_ai_ready",
    };
  }
  if (req.preferredAsrProvider === "cloudflare" && cfCanRun) {
    const asr = await runCloudflareAsr(env, req);
    return {
      asr,
      fallbackUsed: false,
      routeReason: `Explicit Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
      userStatus: "cloud_ai_ready",
    };
  }
  if (req.preferredAsrProvider === "azure" && azureCanRun) {
    const asr = await runAzureSpeechF0Asr(env, req);
    return {
      asr,
      fallbackUsed: false,
      routeReason: `Explicit route: Microsoft Azure AI Speech F0 (${asr.model}).`,
      userStatus: "cloud_ai_ready",
    };
  }

  let fallbackUsed = false;
  let failureNotes: string[] = [];

  // Route 1: Groq Speech API (Primary when GROQ_API_KEY is configured)
  if (groqCanRun) {
    try {
      if (req.groqDirectTranslate) {
        // Direct Speech -> English translation strictly uses whisper-large-v3 (NEVER turbo!)
        const asr = await runGroqDirectSpeechToEnglish(env, {
          audioBytes: req.audioBytes,
          filename: req.filename,
          mimeType: req.mimeType,
          declaredDurationSec: req.declaredDurationSec,
        });
        return {
          asr,
          fallbackUsed: false,
          routeReason: "Primary route: Groq whisper-large-v3 direct speech-to-English (/audio/translations).",
          userStatus: "cloud_ai_ready",
        };
      }
      const groqModel = req.groqModelOverride === "whisper-large-v3" ? "whisper-large-v3" : "whisper-large-v3-turbo";
      const asr = await runGroqAsr(env, req, groqModel);
      return {
        asr,
        fallbackUsed: false,
        routeReason: `Primary route: Groq ${groqModel} (within free audio quota and 25 MB cap).`,
        userStatus: "cloud_ai_ready",
      };
    } catch (err) {
      failureNotes.push(`Groq: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      fallbackUsed = true;
    }
  }

  // Route 2: Cloudflare Workers AI (Live Zero Data Retention default & automatic failover)
  if (cfCanRun) {
    try {
      const asr = await runCloudflareAsr(env, req);
      const usedLegacyFallbackModel = asr.model !== (env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo");
      const isAlt = fallbackUsed || usedLegacyFallbackModel;
      return {
        asr,
        fallbackUsed: isAlt,
        routeReason: fallbackUsed
          ? `Automatic failover to Cloudflare Workers AI (${asr.model}) after: ${failureNotes.join("; ")}`
          : usedLegacyFallbackModel
            ? `Cloudflare Workers AI fallback model (${asr.model}) used after transient turbo error.`
            : `Active Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
        userStatus: isAlt ? "alternative_provider_active" : "cloud_ai_ready",
      };
    } catch (err) {
      failureNotes.push(`Cloudflare: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      fallbackUsed = true;
    }
  }

  // Route 3: Microsoft Azure AI Speech F0 (Tertiary recurring monthly 5 hr/mo free pool for <=60s WAV/OGG)
  if (azureCanRun) {
    try {
      const asr = await runAzureSpeechF0Asr(env, req);
      return {
        asr,
        fallbackUsed: true,
        routeReason: `Tertiary recurring monthly route: Microsoft Azure AI Speech F0 (${asr.model}).`,
        userStatus: "alternative_provider_active",
      };
    } catch (err) {
      failureNotes.push(`AzureF0: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      fallbackUsed = true;
    }
  }

  // Route 4: Strictly opt-in Google Gemini 3.5 Transcribe (ONLY if explicit training consent was granted)
  if (geminiCanRun) {
    const asr = await runGeminiConsentedTranscribe(env, req, true);
    return {
      asr,
      fallbackUsed: true,
      routeReason: "Opt-in consented audio route: Google Gemini 3.5 Transcribe.",
      userStatus: "alternative_provider_active",
    };
  }

  throw new Error(`PROVIDER_UNAVAILABLE: ${failureNotes.join(" | ") || "No eligible ASR provider succeeded."}`);
}

export async function routeTextTranslation(
  env: Env,
  req: TextTranslateRequest,
  q: QuotaBudgetContext,
  byok?: ByokCredentials,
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

  // Priority 0: Optional Personal API Key Mode (BYOK)
  if (byok?.groqApiKey) {
    const res = await runGroqContextualTranslation(env, req, byok.groqApiKey);
    return {
      result: res,
      routeReason: "Personal BYOK route: Groq llama-3.3-70b-versatile contextual translation.",
    };
  }
  if (byok?.geminiApiKey && req.allowGeminiFreeTierConsent === true) {
    const res = await runGeminiConsentedTextTranslation(env, req, byok.geminiApiKey);
    return {
      result: res,
      routeReason: "Personal BYOK route: Google Gemini 3.5 Flash-Lite contextual translation (explicitly consented).",
    };
  }
  if (byok?.openRouterApiKey) {
    const res = await runOpenRouterFreeTextTranslation(env, req, byok.openRouterApiKey);
    return {
      result: res,
      routeReason: `Personal BYOK route: OpenRouter contextual translation (${res.modelUsed}).`,
    };
  }

  const cfBudgetPct = q.cloudflareNeuronBudget > 0 ? q.cloudflareNeuronsUsed / q.cloudflareNeuronBudget : 1;
  const cfCanRun = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const groqCanRun = isGroqEligible(env, 1024, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const geminiConsented = isGeminiConsentedEligible(env, req.allowGeminiFreeTierConsent);
  const openRouterConsented = isOpenRouterEligible(env, req, q.openRouterDailyReqs);

  // Explicit allowlisted provider selection (never bypasses consent, free allowlist, or daily free caps)
  if (req.preferredMtProvider === "cloudflare" && cfCanRun) {
    const res = await runCloudflareTranslation(env, req);
    return { result: res, routeReason: `Explicit Cloudflare Workers AI translation (${res.modelUsed}).` };
  }
  if (req.preferredMtProvider === "groq" && groqCanRun) {
    const res = await runGroqContextualTranslation(env, req);
    return { result: res, routeReason: `Explicit Groq contextual translation (${res.modelUsed}).` };
  }
  if (req.preferredMtProvider === "gemini") {
    if (!geminiConsented) {
      throw new Error("GEMINI_CONSENT_REQUIRED_OR_UNCONFIGURED");
    }
    const res = await runGeminiConsentedTextTranslation(env, req);
    return { result: res, routeReason: `Explicit consented Google Gemini contextual translation (${res.modelUsed}).` };
  }
  if (req.preferredMtProvider === "openrouter") {
    if (!openRouterConsented) {
      throw new Error("OPENROUTER_CONSENT_OR_QUOTA_BLOCKED");
    }
    const res = await runOpenRouterFreeTextTranslation(env, req);
    return { result: res, routeReason: `Explicit consented OpenRouter Free contextual translation (${res.modelUsed}).` };
  }

  // If Cloudflare Neurons > 80% used and Groq key is configured, offload text translation to Groq first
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
      /* fall through */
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

  // Secondary ZDR: Groq contextual translation if configured
  if (groqCanRun) {
    const res = await runGroqContextualTranslation(env, req);
    return {
      result: { ...res, fallbackUsed: true },
      routeReason: "Alternative provider active: Groq contextual translation (Cloudflare daily Neuron cap reached).",
    };
  }

  // Optional Consented Text-Only Fallbacks (NEVER used without explicit consent)
  if (geminiConsented) {
    try {
      const res = await runGeminiConsentedTextTranslation(env, req);
      return {
        result: { ...res, fallbackUsed: true },
        routeReason: `Opt-in consented text translation via Google Gemini (${res.modelUsed}).`,
      };
    } catch {
      /* try OpenRouter if consented */
    }
  }

  if (openRouterConsented) {
    const res = await runOpenRouterFreeTextTranslation(env, req);
    return {
      result: { ...res, fallbackUsed: true },
      routeReason: `Opt-in text-only translation via OpenRouter Free (${res.modelUsed}; 50 RPD / 20 RPM free cap).`,
    };
  }

  throw new Error("QUOTA_EXHAUSTED: No free translation provider currently has remaining daily capacity.");
}
