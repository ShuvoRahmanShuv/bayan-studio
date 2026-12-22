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
import {
  type FallbackEvent,
  isProviderCircuitOpen,
  recordProviderFailure,
  recordProviderSuccess,
} from "./circuitBreaker";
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
import { getQwenHealth, isQwenAsrEligible, runQwenSingaporeAsr } from "./qwen";
import { getSambaNovaHealth, runSambaNovaBenchmarkTranslation } from "./sambanova";
import {
  type AsrRequest,
  type AsrResult,
  type ByokCredentials,
  type Env,
  type ProviderHealthSnapshot,
  type ProviderId,
  type TextTranslateRequest,
  type TextTranslateResult,
  type TranslationCoverage,
  type UserFriendlyStatus,
  normalizeTargetLang,
  validateSegmentTranslationCompleteness,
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
  fallbackEvents: FallbackEvent[];
  routeReason: string;
  userStatus: UserFriendlyStatus;
}

export interface RoutedTranslationOutcome {
  result: TextTranslateResult;
  routeReason: string;
  fallbackEvents?: FallbackEvent[];
}

export interface CompleteTranslationOutcome {
  result: TextTranslateResult;
  routeReason: string;
  coverage: TranslationCoverage;
  fallbackEvents: FallbackEvent[];
  partialError: string | null;
}

export function getAllProviderHealth(env: Env, q: QuotaBudgetContext): ProviderHealthSnapshot[] {
  return [
    getGroqHealth(env, q.groqAudioSecUsed, q.groqAudioSecBudget),
    getCloudflareHealth(env, q.cloudflareNeuronsUsed, q.cloudflareNeuronBudget),
    getQwenHealth(env),
    getAzureSpeechHealth(env, q.azureMonthlyAudioSecUsed, q.azureMonthlyAudioSecBudget),
    getGeminiHealth(env),
    getOpenRouterHealth(env, q.openRouterDailyReqs),
    getSambaNovaHealth(env),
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
      fallbackEvents: [],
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
      fallbackEvents: [],
      routeReason: "Personal BYOK route: Microsoft Azure AI Speech real-time REST (user-supplied key; never saved or logged).",
      userStatus: "cloud_ai_ready",
    };
  }
  if (byok?.geminiApiKey && req.allowGeminiFreeTierConsent === true) {
    const asr = await runGeminiConsentedTranscribe(env, req, true, byok.geminiApiKey);
    return {
      asr,
      fallbackUsed: false,
      fallbackEvents: [],
      routeReason: "Personal BYOK route: Google Gemini 3.5 Transcribe with explicit consent (user-supplied key; never saved or logged).",
      userStatus: "cloud_ai_ready",
    };
  }

  // Shared free provider routing with KV-backed circuit breaker checks
  const [groqCb, cfCb, azureCb, geminiCb] = await Promise.all([
    isProviderCircuitOpen(env, "groq_speech_api"),
    isProviderCircuitOpen(env, "cloudflare_workers_ai"),
    isProviderCircuitOpen(env, "azure_speech_f0"),
    isProviderCircuitOpen(env, "google_gemini_free_consented"),
  ]);
  const groqCanRun = !groqCb.open && isGroqEligible(env, req.audioBytes.byteLength, q.groqAudioSecUsed, q.groqAudioSecBudget);
  const cfCanRun = !cfCb.open && Boolean(env.AI) && q.cloudflareNeuronsUsed < q.cloudflareNeuronBudget;
  const azureCanRun = !azureCb.open && isAzureSpeechEligible(env, req, q.azureMonthlyAudioSecUsed);
  const geminiCanRun = !geminiCb.open && isGeminiConsentedEligible(env, req.allowGeminiFreeTierConsent);
  const qwenCanRun = isQwenAsrEligible(env, req.audioBytes.byteLength);
  const allowFallback = req.allowFallback !== false;
  const pref = req.preferredAsrProvider && req.preferredAsrProvider !== "auto" ? req.preferredAsrProvider : null;

  let fallbackUsed = false;
  const failureNotes: string[] = [];
  const asrFailures: Array<{ from: string; reason: string; category: FallbackEvent["category"] }> = [];
  const triedProviders = new Set<string>();
  const buildAsrFallbackEvents = (toProvider: string): FallbackEvent[] =>
    asrFailures.map((f) => ({
      stage: "asr",
      from_provider: f.from,
      to_provider: toProvider,
      reason: f.reason,
      category: f.category,
    }));

  // Explicit user-selected Alibaba Cloud Qwen Singapore ASR (Stop-on-Exhaust protected)
  if (pref === "qwen") {
    triedProviders.add("qwen");
    if (!qwenCanRun) {
      const reason = !env.QWEN_API_KEY?.trim()
        ? "QWEN_UNCONFIGURED: Alibaba Cloud Qwen Singapore is not configured."
        : "QUOTA_EXHAUSTED: Alibaba Cloud Qwen free quota exhausted (Stop-on-Exhaust active) or in cooldown.";
      if (!allowFallback) throw new Error(reason);
      failureNotes.push("Qwen: unavailable or Stop-on-Exhaust reached");
      asrFailures.push({ from: "alibaba_qwen_ap_se1", reason: "free_quota_or_cooldown", category: "quota_exhausted" });
      fallbackUsed = true;
    } else {
      try {
        const asr = await runQwenSingaporeAsr(env, req);
        recordProviderSuccess("alibaba_qwen_ap_se1");
        return {
          asr,
          fallbackUsed: false,
          fallbackEvents: [],
          routeReason: `User-selected Singapore free-quota ASR route: Alibaba Cloud Qwen (${asr.model}, Stop-on-Exhaust active).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const info = await recordProviderFailure(env, "alibaba_qwen_ap_se1", err);
        if (!allowFallback) throw err;
        failureNotes.push(`Qwen: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
        asrFailures.push({ from: "alibaba_qwen_ap_se1", reason: info.shortReason, category: info.category });
        fallbackUsed = true;
      }
    }
  }

  // Gap-recovery verification mode: use full whisper-large-v3 (or Cloudflare cross-check) for missed spoken regions
  if (req.gapRecovery && !pref) {
    if (cfCanRun && !triedProviders.has("cloudflare")) {
      triedProviders.add("cloudflare");
      try {
        const asr = await runCloudflareAsr(env, req);
        if (asr.segments.length > 0) {
          recordProviderSuccess("cloudflare_workers_ai");
          return {
            asr,
            fallbackUsed: true,
            fallbackEvents: [],
            routeReason: `V9 missing-speech verification route: Cloudflare Workers AI (${asr.model}).`,
            userStatus: "alternative_provider_active",
          };
        }
      } catch {
        /* continue to Groq whisper-large-v3 */
      }
    }
    if (groqCanRun && !triedProviders.has("groq")) {
      triedProviders.add("groq");
      try {
        const asr = await runGroqAsr(env, req, "whisper-large-v3");
        recordProviderSuccess("groq_speech_api");
        return {
          asr,
          fallbackUsed: true,
          fallbackEvents: [],
          routeReason: "V9 missing-speech verification route: Groq whisper-large-v3 (temperature 0.2).",
          userStatus: "alternative_provider_active",
        };
      } catch {
        /* fall through to standard chain */
      }
    }
  }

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
        recordProviderSuccess("google_gemini_free_consented");
        return {
          asr,
          fallbackUsed: false,
          fallbackEvents: [],
          routeReason: `User-selected consented route: Google Gemini (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const info = await recordProviderFailure(env, "google_gemini_free_consented", err);
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Gemini: ${msg.slice(0, 60)}`);
        asrFailures.push({ from: "google_gemini_free_consented", reason: info.shortReason, category: info.category });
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
      asrFailures.push({ from: "groq_speech_api", reason: groqCb.open ? "circuit_cooldown" : "quota_or_unavailable", category: groqCb.open ? "rate_limited" : "quota_exhausted" });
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
        recordProviderSuccess("groq_speech_api");
        return {
          asr,
          fallbackUsed: false,
          fallbackEvents: [],
          routeReason: `User-selected route: Groq Speech API (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const info = await recordProviderFailure(env, "groq_speech_api", err);
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Groq: ${msg.slice(0, 60)}`);
        asrFailures.push({ from: "groq_speech_api", reason: info.shortReason, category: info.category });
        fallbackUsed = true;
      }
    }
  } else if (pref === "cloudflare") {
    triedProviders.add("cloudflare");
    if (!cfCanRun) {
      const reason = "QUOTA_EXHAUSTED: Cloudflare Workers AI daily free Neuron budget reached or in cooldown. Resets at 00:00 UTC.";
      if (!allowFallback) throw new Error(reason);
      failureNotes.push(reason.slice(0, 70));
      asrFailures.push({ from: "cloudflare_workers_ai", reason: cfCb.open ? "circuit_cooldown" : "quota_exhausted", category: cfCb.open ? "rate_limited" : "quota_exhausted" });
      fallbackUsed = true;
    } else {
      try {
        const asr = await runCloudflareAsr(env, req);
        recordProviderSuccess("cloudflare_workers_ai");
        return {
          asr,
          fallbackUsed: false,
          fallbackEvents: [],
          routeReason: `User-selected Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const info = await recordProviderFailure(env, "cloudflare_workers_ai", err);
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`Cloudflare: ${msg.slice(0, 60)}`);
        asrFailures.push({ from: "cloudflare_workers_ai", reason: info.shortReason, category: info.category });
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
      asrFailures.push({ from: "azure_speech_f0", reason: "unavailable", category: "quota_exhausted" });
      fallbackUsed = true;
    } else {
      try {
        const asr = await runAzureSpeechF0Asr(env, req);
        recordProviderSuccess("azure_speech_f0");
        return {
          asr,
          fallbackUsed: false,
          fallbackEvents: [],
          routeReason: `User-selected route: Microsoft Azure AI Speech F0 (${asr.model}).`,
          userStatus: "cloud_ai_ready",
        };
      } catch (err) {
        const info = await recordProviderFailure(env, "azure_speech_f0", err);
        const msg = err instanceof Error ? err.message : String(err);
        if (!allowFallback) throw err;
        failureNotes.push(`AzureF0: ${msg.slice(0, 60)}`);
        asrFailures.push({ from: "azure_speech_f0", reason: info.shortReason, category: info.category });
        fallbackUsed = true;
      }
    }
  }

  if (!groqCanRun && !cfCanRun && !azureCanRun && !geminiCanRun) {
    throw new Error("QUOTA_EXHAUSTED: All configured free cloud ASR providers have reached free capacity or temporary cooldown.");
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
        recordProviderSuccess("groq_speech_api");
        return {
          asr,
          fallbackUsed,
          fallbackEvents: buildAsrFallbackEvents("groq_speech_api"),
          routeReason: fallbackUsed
            ? `Automatic failover to Groq whisper-large-v3 after: ${failureNotes.join("; ")}`
            : "Auto route: Groq whisper-large-v3 direct speech-to-English (/audio/translations).",
          userStatus: fallbackUsed ? "alternative_provider_active" : "cloud_ai_ready",
        };
      }
      const groqModel = req.groqModelOverride === "whisper-large-v3" ? "whisper-large-v3" : "whisper-large-v3-turbo";
      const asr = await runGroqAsr(env, req, groqModel);
      recordProviderSuccess("groq_speech_api");
      return {
        asr,
        fallbackUsed,
        fallbackEvents: buildAsrFallbackEvents("groq_speech_api"),
        routeReason: fallbackUsed
          ? `Automatic failover to Groq ${groqModel} after: ${failureNotes.join("; ")}`
          : `Auto route: Groq ${groqModel} (fastest verified Arabic/multilingual ASR within free quota).`,
        userStatus: fallbackUsed ? "alternative_provider_active" : "cloud_ai_ready",
      };
    } catch (err) {
      const info = await recordProviderFailure(env, "groq_speech_api", err);
      failureNotes.push(`Groq: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      asrFailures.push({ from: "groq_speech_api", reason: info.shortReason, category: info.category });
      fallbackUsed = true;
    }
  } else if (Boolean(env.GROQ_API_KEY?.trim()) && !triedProviders.has("groq") && !groqCanRun) {
    asrFailures.push({
      from: "groq_speech_api",
      reason: groqCb.open ? "circuit_cooldown" : "daily_budget_reached",
      category: groqCb.open ? "rate_limited" : "quota_exhausted",
    });
    fallbackUsed = true;
  }

  // Auto / ZDR Failover Route 2: Cloudflare Workers AI (Live Zero Data Retention default & automatic failover)
  if (cfCanRun && !triedProviders.has("cloudflare")) {
    try {
      const asr = await runCloudflareAsr(env, req);
      recordProviderSuccess("cloudflare_workers_ai");
      const usedLegacyFallbackModel = asr.model !== (env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo");
      const isAlt = fallbackUsed || usedLegacyFallbackModel;
      return {
        asr,
        fallbackUsed: isAlt,
        fallbackEvents: buildAsrFallbackEvents("cloudflare_workers_ai"),
        routeReason: fallbackUsed
          ? `Automatic failover to Cloudflare Workers AI (${asr.model}) after: ${failureNotes.join("; ")}`
          : usedLegacyFallbackModel
            ? `Cloudflare Workers AI fallback model (${asr.model}) used after transient turbo error.`
            : `Auto Zero-Data-Retention route: Cloudflare Workers AI (${asr.model}).`,
        userStatus: isAlt ? "alternative_provider_active" : "cloud_ai_ready",
      };
    } catch (err) {
      const info = await recordProviderFailure(env, "cloudflare_workers_ai", err);
      failureNotes.push(`Cloudflare: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      asrFailures.push({ from: "cloudflare_workers_ai", reason: info.shortReason, category: info.category });
      fallbackUsed = true;
    }
  }

  // Auto / ZDR Failover Route 3: Microsoft Azure AI Speech F0 (Tertiary recurring monthly 5 hr/mo free pool for <=60s WAV/OGG)
  if (azureCanRun && !triedProviders.has("azure")) {
    try {
      const asr = await runAzureSpeechF0Asr(env, req);
      recordProviderSuccess("azure_speech_f0");
      return {
        asr,
        fallbackUsed: true,
        fallbackEvents: buildAsrFallbackEvents("azure_speech_f0"),
        routeReason: `Tertiary recurring monthly route: Microsoft Azure AI Speech F0 (${asr.model}).`,
        userStatus: "alternative_provider_active",
      };
    } catch (err) {
      const info = await recordProviderFailure(env, "azure_speech_f0", err);
      failureNotes.push(`AzureF0: ${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      asrFailures.push({ from: "azure_speech_f0", reason: info.shortReason, category: info.category });
      fallbackUsed = true;
    }
  }

  // Route 4: Strictly opt-in Google Gemini 3.5 Transcribe (ONLY if explicit training consent was granted)
  if (geminiCanRun && !triedProviders.has("gemini")) {
    const asr = await runGeminiConsentedTranscribe(env, req, true);
    recordProviderSuccess("google_gemini_free_consented");
    return {
      asr,
      fallbackUsed: true,
      fallbackEvents: buildAsrFallbackEvents("google_gemini_free_consented"),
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
  } else if (prefMt === "sambanova") {
    // Strictly opt-in preview benchmark provider — NEVER used in automatic production customer routing
    triedMt.add("sambanova");
    try {
      const res = await runSambaNovaBenchmarkTranslation(env, normalizedReq);
      return {
        result: res,
        routeReason: `Explicit benchmark-only Preview route (${normTgt}): SambaNova Cloud (${res.modelUsed}).`,
      };
    } catch (err) {
      if (!allowFallback) throw err;
      mtFailureNotes.push(`SambaNova Preview: ${(err instanceof Error ? err.message : String(err)).slice(0, 90)}`);
      mtFallbackTriggered = true;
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

/**
 * V8.4 Translation Completeness Orchestrator:
 * - Splits cues into bounded batches (<= 20 cues) so LLM output tokens never truncate mid-array.
 * - Validates EVERY single cue ID individually via `validateSegmentTranslationCompleteness()`.
 * - Retries ONLY missing or invalid segment IDs (up to 2 targeted passes, escalating across authorized
 *   compatible providers when fallback is allowed, strictly preserving target language & consent).
 * - NEVER silently substitutes original source text as translated text.
 */
export async function routeCompleteTextTranslation(
  env: Env,
  req: TextTranslateRequest,
  q: QuotaBudgetContext,
  byok?: ByokCredentials,
): Promise<CompleteTranslationOutcome> {
  const normTgt = normalizeTargetLang(req.targetLanguage).code;
  const srcBase = (req.sourceLanguage || "auto").trim().toLowerCase().slice(0, 2);

  if (!req.cues.length || normTgt === "none" || (srcBase !== "au" && srcBase === normTgt)) {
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
      coverage: {
        total: req.cues.length,
        translated: req.cues.length,
        missing_ids: [],
        complete: true,
      },
      fallbackEvents: [],
      partialError: null,
    };
  }

  const finalTranslations = new Map<number, string>();
  const fallbackEvents: FallbackEvent[] = [];
  let totalLatencyMs = 0;
  let totalNeurons = 0;
  let lastProvider: ProviderId | "passthrough" = "cloudflare_workers_ai";
  let lastModel = "";
  let lastRouteReason = "";
  let anyFallback = false;
  let anyByok = false;
  let lastErrorMsg: string | null = null;

  const BATCH_SIZE = 20;
  for (let i = 0; i < req.cues.length; i += BATCH_SIZE) {
    const batch = req.cues.slice(i, i + BATCH_SIZE);
    try {
      const outcome = await routeTextTranslation(
        env,
        { ...req, cues: batch },
        { ...q, cloudflareNeuronsUsed: q.cloudflareNeuronsUsed + totalNeurons },
        byok,
      );
      totalLatencyMs += outcome.result.latencyMs;
      totalNeurons += outcome.result.estNeurons;
      lastProvider = outcome.result.provider;
      lastModel = outcome.result.modelUsed;
      lastRouteReason = outcome.routeReason;
      if (outcome.result.fallbackUsed) anyFallback = true;
      if (outcome.result.byokUsed) anyByok = true;
      if (outcome.fallbackEvents?.length) fallbackEvents.push(...outcome.fallbackEvents);

      const check = validateSegmentTranslationCompleteness(
        batch,
        outcome.result.translations,
        normTgt,
        req.sourceLanguage,
      );
      for (const [id, txt] of check.validTranslations.entries()) {
        finalTranslations.set(id, txt);
      }
      if (!check.complete && check.reason) {
        lastErrorMsg = check.reason;
      }
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : String(err);
      if (lastProvider !== "passthrough") {
        await recordProviderFailure(env, lastProvider, err, Boolean(byok?.groqApiKey || byok?.geminiApiKey || byok?.openRouterApiKey));
      }
    }
  }

  // Targeted recovery passes ONLY for missing or invalid segment IDs (never re-translating already valid cues!)
  const allowFallback = req.allowFallback !== false;
  for (let retryPass = 0; retryPass < 2; retryPass++) {
    const missingCues = req.cues.filter((c) => !finalTranslations.has(c.id));
    if (missingCues.length === 0) break;

    // On pass 2, rotate to an alternate authorized compatible provider if fallback is allowed
    let retryPreferred = req.preferredMtProvider;
    let retryModel = req.preferredMtModel;
    if (retryPass === 1 && allowFallback) {
      if (lastProvider === "groq_speech_api") {
        retryPreferred = "cloudflare";
        retryModel = undefined;
      } else if (lastProvider === "cloudflare_workers_ai" && env.GROQ_API_KEY?.trim()) {
        retryPreferred = "groq";
        retryModel = undefined;
      }
    }

    const RETRY_BATCH = 8;
    for (let j = 0; j < missingCues.length; j += RETRY_BATCH) {
      const subBatch = missingCues.slice(j, j + RETRY_BATCH);
      try {
        const prevProv = lastProvider;
        const outcome = await routeTextTranslation(
          env,
          {
            ...req,
            cues: subBatch,
            preferredMtProvider: retryPreferred,
            preferredMtModel: retryModel,
          },
          { ...q, cloudflareNeuronsUsed: q.cloudflareNeuronsUsed + totalNeurons },
          byok,
        );
        totalLatencyMs += outcome.result.latencyMs;
        totalNeurons += outcome.result.estNeurons;
        if (outcome.result.provider !== prevProv) {
          anyFallback = true;
          fallbackEvents.push({
            stage: "translation",
            from_provider: String(prevProv),
            to_provider: String(outcome.result.provider),
            reason: `targeted_missing_segment_recovery_pass_${retryPass + 1}`,
            category: "temporary_5xx",
          });
        }
        lastProvider = outcome.result.provider;
        lastModel = outcome.result.modelUsed;
        lastRouteReason = outcome.routeReason;
        if (outcome.result.fallbackUsed) anyFallback = true;
        if (outcome.result.byokUsed) anyByok = true;

        const check = validateSegmentTranslationCompleteness(
          subBatch,
          outcome.result.translations,
          normTgt,
          req.sourceLanguage,
        );
        for (const [id, txt] of check.validTranslations.entries()) {
          finalTranslations.set(id, txt);
        }
      } catch (err) {
        lastErrorMsg = err instanceof Error ? err.message : String(err);
      }
    }
  }

  const finalCheck = validateSegmentTranslationCompleteness(
    req.cues,
    finalTranslations,
    normTgt,
    req.sourceLanguage,
  );
  const allMissingIds = [...finalCheck.missingIds, ...finalCheck.invalidIds].sort((a, b) => a - b);

  return {
    result: {
      provider: lastProvider,
      modelUsed: lastModel,
      translations: finalCheck.validTranslations,
      latencyMs: totalLatencyMs,
      estNeurons: totalNeurons,
      fallbackUsed: anyFallback,
      byokUsed: anyByok,
    },
    routeReason: finalCheck.complete
      ? lastRouteReason || `Translated ${finalCheck.translated}/${finalCheck.total} segments (${normTgt}).`
      : `${lastRouteReason || "Partial translation"} (${finalCheck.translated}/${finalCheck.total} segments translated; ${allMissingIds.length} missing).`,
    coverage: {
      total: finalCheck.total,
      translated: finalCheck.translated,
      missing_ids: allMissingIds,
      complete: finalCheck.complete,
    },
    fallbackEvents,
    partialError: finalCheck.complete ? null : lastErrorMsg || finalCheck.reason || "Some caption segments could not be translated.",
  };
}
