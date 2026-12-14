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
import {
  type AsrRequest,
  type AsrResult,
  type ByokCredentials,
  type Env,
  type ProviderHealthSnapshot,
  type TextTranslateRequest,
  type TextTranslateResult,
  type UserFriendlyStatus,
  normalizeTargetLang,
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
  const allowFallback = req.allowFallback !== false;
  const pref = req.preferredAsrProvider && req.preferredAsrProvider !== "auto" ? req.preferredAsrProvider : null;

  let fallbackUsed = false;
  const failureNotes: string[] = [];
  const triedProviders = new Set<string>();

  // Explicit user-selected ASR provider (honors consent, quota caps, and fallback preference strictly)
  if (pref === "gemini") {
    triedProviders.add("gemini");
    if (req.allowGeminiFreeTierConsent !== true) {
      throw new Error("GEMINI_CONSENT_REQUIRED: Google Gemini requires explicit user consent before sending audio.");
    }
    if (!geminiCanRun) {
      if (!allowFallback) {
        throw new Error("GEMINI_UNAVAILABLE: Google Gemini is not configured or is in temporary rate-limit cooldown.");
      }
      failureNotes.push("Gemini: unavailable or in cooldown");
      fallbackUsed = true;
    } else {
      try {
        const asr = await runGeminiConsentedTranscribe(env, req, true);
        return {
          asr,
          fallbackUsed: false,
          routeReason: `User-selected consented route: Google Gemini (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Gemini: ${msg.slice(0, 60)}`);
        fallbackUsed = true;
      }
    }
  } else if (pref === "groq") {
    triedProviders.add("groq");
    const groqModel = req.groqModelOverride === "whisper-large-v3" ? "whisper-large-v3" : "whisper-large-v3-turbo";
    if (!groqCanRun) {
      const reason = !env.GROQ_API_KEY?.trim()
        ? "GROQ_UNCONFIGURED: Groq Speech API is not configured."
        : q.groqAudioSecUsed >= q.groqAudioSecBudget
          ? "QUOTA_EXHAUSTED: Groq daily free audio budget reached. Resets at 00:00 UTC."
          : "GROQ_UNAVAILABLE: Groq is in temporary rate-limit cooldown or chunk exceeds 24 MB.";
      if (!allowFallback) throw new Error(reason);
      failureNotes.push(reason.slice(0, 70));
      fallbackUsed = true;
    } else {
      try {
        const asr = req.groqDirectTranslate
          ? await runGroqDirectSpeechToEnglish(env, {
              audioBytes: req.audioBytes,
              filename: req.filename,
              mimeType: req.mimeType,
              declaredDurationSec: req.declaredDurationSec,
            })
          : await runGroqAsr(env, req, groqModel);
        return {
          asr,
          fallbackUsed: false,
          routeReason: `User-selected route: Groq Speech API (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Groq: ${msg.slice(0, 60)}`);
        fallbackUsed = true;
      }
    }
  } else if (pref === "cloudflare") {
    triedProviders.add("cloudflare");
    if (!cfCanRun) {
      const reason = "QUOTA_EXHAUSTED: Cloudflare Workers AI daily free Neuron budget reached. Resets at 00:00 UTC.";
      if (!allowFallback) throw new Error(reason);
      failureNotes.push(reason.slice(0, 70));
      fallbackUsed = true;
    } else {
      try {
        const asr = await runCloudflareAsr(env, req);
        return {
          asr,
          fallbackUsed: false,
          routeReason: `User-selected Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Cloudflare: ${msg.slice(0, 60)}`);
        fallbackUsed = true;
      }
    }
  } else if (pref === "azure") {
    triedProviders.add("azure");
    if (!azureCanRun) {
      const reason = !(env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim())
        ? "AZURE_UNCONFIGURED: Microsoft Azure Speech F0 is not configured."
        : "QUOTA_EXHAUSTED: Azure Speech F0 monthly free allowance reached or audio format unsupported (requires <=60s WAV/OGG).";
      if (!allowFallback) throw new Error(reason);
      failureNotes.push(reason.slice(0, 70));
      fallbackUsed = true;
    } else {
      try {
        const asr = await runAzureSpeechF0Asr(env, req);
        return {
          asr,
          fallbackUsed: false,
          routeReason: `User-selected route: Microsoft Azure AI Speech F0 (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`AzureF0: ${msg.slice(0, 60)}`);
        fallbackUsed = true;
      }
    }
  }

  if (!groqCanRun && !cfCanRun && !azureCanRun && !geminiCanRun) {
    throw new Error("QUOTA_EXHAUSTED: All configured free cloud ASR providers have reached free capacity.");
  }

  // Auto / ZDR Failover Route 1: Groq Speech API (Primary when GROQ_API_KEY is configured)
  if (groqCanRun && !triedProviders.has("groq")) {
    try {
      if (req.groqDirectTranslate) {
        const asr = await runGroqDirectSpeechToEnglish(env, {
          audioBytes: req.audioBytes,
          filename: req.filename,
          mimeType: req.mimeType,
          declaredDurationSec: req.declaredDurationSec,
        });
        return {
          asr,
          fallbackUsed,
          routeReason: fallbackUsed
            ? `Automatic failover to Groq whisper-large-v3 after: ${failureNotes.join("; ")}`
            : "Auto route: Groq whisper-large-v3 direct speech-to-English (/audio/translations).",
          userStatus: fallbackUsed ? "alternative_provider_active" : "cloud_ai_ready",
        };
      }
      const groqModel = req.groqModelOverride === "whisper-large-v3" ? "whisper-large-v3" : "whisper-large-v3-turbo";
      const asr = await runGroqAsr(env, req, groqModel);
      return {
        asr,
        fallbackUsed,
        routeReason: fallbackUsed
          ? `Automatic failover to Groq ${groqModel} after: ${failureNotes.join("; ")}`
          : `Auto route: Groq ${groqModel} (fastest verified Arabic/multilingual ASR within free quota).`,
        userStatus: fallbackUsed ? "alternative_provider_active" : "cloud_ai_ready",
      };
    } catch (err) {
      failureNotes.push(`Groq: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      fallbackUsed = true;
    }
  }

  // Auto / ZDR Failover Route 2: Cloudflare Workers AI (Live Zero Data Retention default & automatic failover)
  if (cfCanRun && !triedProviders.has("cloudflare")) {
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
            : `Auto Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
        userStatus: isAlt ? "alternative_provider_active" : "cloud_ai_ready",
      };
    } catch (err) {
      failureNotes.push(`Cloudflare: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      fallbackUsed = true;
    }
  }

  // Auto / ZDR Failover Route 3: Microsoft Azure AI Speech F0 (Tertiary recurring monthly 5 hr/mo free pool for <=60s WAV/OGG)
  if (azureCanRun && !triedProviders.has("azure")) {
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
  if (geminiCanRun && !triedProviders.has("gemini")) {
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
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const normalizedReq: TextTranslateRequest = { ...req, targetLanguage: normTgt };
  const srcBase = (req.sourceLanguage || "auto").trim().toLowerCase().slice(0, 2);

  if (!normalizedReq.cues.length || normTgt === "none" || (srcBase !== "au" && srcBase === normTgt)) {
    const pass = new Map<number, string>();
    for (const c of normalizedReq.cues) pass.set(c.id, c.text);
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
    const res = await runGroqContextualTranslation(env, normalizedReq, byok.groqApiKey);
    return {
      result: res,
      routeReason: `Personal BYOK route: Groq (${res.modelUsed}) contextual translation (${normTgt}).`,
    };
  }
  if (byok?.geminiApiKey && normalizedReq.allowGeminiFreeTierConsent === true) {
    const res = await runGeminiConsentedTextTranslation(env, normalizedReq, byok.geminiApiKey);
    return {
      result: res,
      routeReason: `Personal BYOK route: Google Gemini (${res.modelUsed}) contextual translation (${normTgt}, explicitly consented).`,
    };
  }
  if (byok?.openRouterApiKey) {
    const res = await runOpenRouterFreeTextTranslation(env, normalizedReq, byok.openRouterApiKey);
    return {
      result: res,
      routeReason: `Personal BYOK route: OpenRouter contextual translation (${res.modelUsed}, ${normTgt}).`,
    };
  }

  const cfBudgetPct = q.cloudflareNeuronBudget > 0 ? q.cloudflareNeuronsUsed / q.cloudflareNeuronBudget : 1;
  const cfCanRun = Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const groqCanRun = isGroqEligible(env, 1024, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const geminiConsented = isGeminiConsentedEligible(env, normalizedReq.allowGeminiFreeTierConsent);
  const openRouterConsented = isOpenRouterEligible(env, normalizedReq, q.openRouterDailyReqs);
  const allowFallback = normalizedReq.allowFallback !== false;
  const prefMt = normalizedReq.preferredMtProvider && normalizedReq.preferredMtProvider !== "auto" ? normalizedReq.preferredMtProvider : null;

  let mtFallbackTriggered = false;
  const mtFailureNotes: string[] = [];
  const triedMt = new Set<string>();

  // Explicit user-selected translation provider (strictly honors consent, free allowlist, target-language verification, and fallback preference)
  if (prefMt === "cloudflare") {
    triedMt.add("cloudflare");
    if (!cfCanRun) {
      const reason = "QUOTA_EXHAUSTED: Cloudflare Workers AI daily free Neuron budget reached.";
      if (!allowFallback) throw new Error(reason);
      mtFailureNotes.push(reason);
      mtFallbackTriggered = true;
    } else {
      try {
        const res = await runCloudflareTranslation(env, normalizedReq);
        return { result: res, routeReason: `User-selected Zero-Data-Retention translation (${normTgt}): Cloudflare Workers AI (${res.modelUsed}).` };
      } catch (err) {
        if (!allowFallback) throw err;
        mtFailureNotes.push(`Cloudflare MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
        mtFallbackTriggered = true;
      }
    }
  } else if (prefMt === "groq") {
    triedMt.add("groq");
    if (!groqCanRun) {
      const reason = !env.GROQ_API_KEY?.trim()
        ? "GROQ_UNCONFIGURED: Groq API is not configured."
        : "QUOTA_EXHAUSTED: Groq free allowance reached or temporarily in cooldown.";
      if (!allowFallback) throw new Error(reason);
      mtFailureNotes.push(reason);
      mtFallbackTriggered = true;
    } else {
      try {
        const res = await runGroqContextualTranslation(env, normalizedReq);
        return { result: res, routeReason: `User-selected translation (${normTgt}): Groq (${res.modelUsed}).` };
      } catch (err) {
        if (!allowFallback) throw err;
        mtFailureNotes.push(`Groq MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
        mtFallbackTriggered = true;
      }
    }
  } else if (prefMt === "gemini") {
    triedMt.add("gemini");
    if (normalizedReq.allowGeminiFreeTierConsent !== true) {
      throw new Error("GEMINI_CONSENT_REQUIRED: Google Gemini requires explicit user consent before sending subtitle text.");
    }
    if (!geminiConsented) {
      if (!allowFallback) throw new Error("GEMINI_UNAVAILABLE: Google Gemini is unconfigured or in cooldown.");
      mtFailureNotes.push("Gemini MT: unavailable");
      mtFallbackTriggered = true;
    } else {
      try {
        const res = await runGeminiConsentedTextTranslation(env, normalizedReq);
        return { result: res, routeReason: `User-selected consented translation (${normTgt}): Google Gemini (${res.modelUsed}).` };
      } catch (err) {
        if (!allowFallback) throw err;
        mtFailureNotes.push(`Gemini MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
        mtFallbackTriggered = true;
      }
    }
  } else if (prefMt === "openrouter") {
    triedMt.add("openrouter");
    if (normalizedReq.allowOpenRouterFreeConsent !== true && normalizedReq.allowGeminiFreeTierConsent !== true) {
      throw new Error("OPENROUTER_CONSENT_REQUIRED: OpenRouter Free requires explicit opt-in consent before sending subtitle text.");
    }
    if (!openRouterConsented) {
      const reason = !env.OPENROUTER_API_KEY?.trim()
        ? "OPENROUTER_UNCONFIGURED: OpenRouter Free is not configured."
        : "QUOTA_EXHAUSTED: OpenRouter Free daily/minute request cap reached (50 RPD / 20 RPM).";
      if (!allowFallback) throw new Error(reason);
      mtFailureNotes.push(reason);
      mtFallbackTriggered = true;
    } else {
      try {
        const res = await runOpenRouterFreeTextTranslation(env, normalizedReq);
        return { result: { ...res, fallbackUsed: false }, routeReason: `User-selected consented translation (${normTgt}): OpenRouter Free (${res.modelUsed}).` };
      } catch (err) {
        if (!allowFallback) throw err;
        mtFailureNotes.push(`OpenRouter MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
        mtFallbackTriggered = true;
      }
    }
  }

  // Auto priority:
  // - For Bangla/Urdu/Persian/Turkish targets (or when Cloudflare Neurons >= 80%), prefer Groq first
  //   (verified native Bengali/South-Asian script LLM support with 0 Cloudflare Neurons burned),
  //   then automatically fail over to Cloudflare Workers AI (Gemma-3-12B -> M2M100).
  const preferGroqFirst =
    normTgt === "bn" || normTgt === "ur" || normTgt === "fa" || normTgt === "tr" || cfBudgetPct >= 0.8;

  if (preferGroqFirst && groqCanRun && !triedMt.has("groq")) {
    triedMt.add("groq");
    try {
      const res = await runGroqContextualTranslation(env, normalizedReq);
      return {
        result: { ...res, fallbackUsed: mtFallbackTriggered || res.fallbackUsed },
        routeReason: mtFallbackTriggered
          ? `Automatic failover to Groq (${res.modelUsed}) for ${normTgt} after: ${mtFailureNotes.join("; ")}`
          : normTgt === "bn"
            ? `Auto Bangla route: Groq (${res.modelUsed}) selected for natural Bangladeshi Bangla (বাংলা) subtitle accuracy.`
            : `Auto route: Groq (${res.modelUsed}) selected for ${normTgt} translation.`,
      };
    } catch (err) {
      mtFailureNotes.push(`Groq MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
      mtFallbackTriggered = true;
    }
  }

  // Primary Zero-Data-Retention contextual translation: Cloudflare Workers AI (Llama 4 Scout for EN / Gemma-3-12B -> M2M100 for BN)
  if (cfCanRun && !triedMt.has("cloudflare")) {
    triedMt.add("cloudflare");
    try {
      const res = await runCloudflareTranslation(env, normalizedReq);
      return {
        result: { ...res, fallbackUsed: mtFallbackTriggered || res.fallbackUsed },
        routeReason: mtFallbackTriggered
          ? `Automatic failover to Cloudflare Workers AI (${res.modelUsed}) for ${normTgt} after: ${mtFailureNotes.join("; ")}`
          : res.fallbackUsed
            ? `Cloudflare Workers AI translation fallback (${res.modelUsed}) for ${normTgt}.`
            : `Auto Zero-Data-Retention translation (${normTgt}): Cloudflare Workers AI (${res.modelUsed}).`,
      };
    } catch (err) {
      mtFailureNotes.push(`Cloudflare MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
      mtFallbackTriggered = true;
    }
  }

  // Secondary ZDR: Groq contextual translation if not yet attempted
  if (groqCanRun && !triedMt.has("groq")) {
    triedMt.add("groq");
    try {
      const res = await runGroqContextualTranslation(env, normalizedReq);
      return {
        result: { ...res, fallbackUsed: true },
        routeReason: mtFailureNotes.length
          ? `Automatic failover to Groq (${res.modelUsed}) for ${normTgt} after: ${mtFailureNotes.join("; ")}`
          : `Alternative provider active: Groq (${res.modelUsed}) contextual translation (${normTgt}).`,
      };
    } catch (err) {
      mtFailureNotes.push(`Groq MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
      mtFallbackTriggered = true;
    }
  }

  // Optional Consented Text-Only Fallbacks (NEVER used without explicit consent)
  if (geminiConsented && !triedMt.has("gemini")) {
    triedMt.add("gemini");
    try {
      const res = await runGeminiConsentedTextTranslation(env, normalizedReq);
      return {
        result: { ...res, fallbackUsed: true },
        routeReason: `Opt-in consented text translation (${normTgt}) via Google Gemini (${res.modelUsed}).`,
      };
    } catch (err) {
      mtFailureNotes.push(`Gemini MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
    }
  }

  if (openRouterConsented && !triedMt.has("openrouter")) {
    triedMt.add("openrouter");
    try {
      const res = await runOpenRouterFreeTextTranslation(env, normalizedReq);
      return {
        result: { ...res, fallbackUsed: true },
        routeReason: `Opt-in text-only translation (${normTgt}) via OpenRouter Free (${res.modelUsed}; 50 RPD / 20 RPM free cap).`,
      };
    } catch (err) {
      mtFailureNotes.push(`OpenRouter MT: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
    }
  }

  const allMismatch = mtFailureNotes.length > 0 && mtFailureNotes.every((n) => /TARGET_LANGUAGE_MISMATCH/i.test(n));
  if (allMismatch) {
    throw new Error(`TARGET_LANGUAGE_MISMATCH: ${mtFailureNotes.join(" | ")}`);
  }
  throw new Error(`QUOTA_EXHAUSTED: ${mtFailureNotes.join(" | ") || "No free translation provider currently has remaining daily capacity."}`);
}
