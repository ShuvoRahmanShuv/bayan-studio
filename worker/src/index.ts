/**
 * Bayan Studio v6 — Public Free Full-Stack API Gateway (Cloudflare Workers + D1 + Modular AI Router)
 *
 * Endpoints:
 * - GET  /v1/health              -> Multi-provider health, D1 status, zero-cost quota telemetry
 * - GET  /v1/providers           -> Full AI provider capability, privacy, and rate-limit matrix
 * - GET  /v1/stats               -> Aggregate non-PII daily usage & provider latency stats from D1
 * - GET  /v1/jobs/:jobId         -> Job processing record from D1
 * - POST /v1/transcribe-chunk    -> Modular routed ASR + contextual translation + D1/KV idempotency
 * - POST /v1/translate-segments  -> Modular routed text translation (+ optional consented Gemini)
 * - GET/PUT/DELETE /v1/projects  -> Optional lightweight subtitle-only project sync in D1 (zero video storage)
 * - GET/PUT /v1/preferences      -> Session-scoped user preferences in D1
 */

import {
  ALLOWED_PRODUCT_EVENTS,
  getAdminOverview,
  recordFeedbackSubmission,
  recordProductEvent,
} from "./analytics";
import {
  authenticateRequest,
  buildSessionCookie,
  constantTimeEqualHex,
  createPasswordResetRequest,
  deleteUserAccount,
  deleteUserProject,
  duplicateUserProject,
  exportFullUserData,
  extractAuthToken,
  getAccountUsage,
  getPlanConfig,
  getUserProjectById,
  listUserProjects,
  loginUser,
  logoutAllSessions,
  logoutSession,
  recordAccountUsage,
  registerUser,
  renameUserProject,
  sha256Hex,
  updateAccountSettings,
  upsertUserProject,
} from "./auth";
import {
  processPaddleWebhookEvent,
  verifyPaddleSignature,
} from "./billing";
import {
  getDailyUsageSnapshot,
  getJobOwner,
  getPlanDailyEntitlement,
  listAllDailyPlans,
  recordJobOwner,
  releaseDailyAudioQuota,
  reserveDailyAudioQuota,
  settleDailyAudioQuota,
} from "./dailyQuota";
import {
  buildGuestCookieHeader,
  clearRateLimitBucket,
  consumeRateLimit,
  getAdminSecurityReport,
  logSecurityEvent,
  mintSignedGuestToken,
  readBoundedBytes,
  readBoundedJson,
  resolveVerifiedGuestFromRequest,
  sanitizeAudioFilename,
  validateAudioMagicBytes,
  verifyCsrfProtection,
} from "./security";
import {
  deleteSavedProject,
  getDailyQuotaState,
  getIdempotentChunk,
  getIpHourlyCount,
  getJobRecord,
  getPublicStats,
  getSessionChunkCount,
  getUserPreferences,
  incrementIpHourlyCount,
  incrementSessionUsage,
  listSavedProjects,
  recordProviderUsage,
  saveIdempotentChunk,
  saveProjectMetadata,
  saveUserPreferences,
  upsertJobRecord,
} from "./db";
import { generateAiCaptionStyle } from "./providers/aiStyleGenerator";
import {
  type QuotaBudgetContext,
  computeOverallUserStatus,
  getAllProviderHealth,
  routeAsrRequest,
  routeCompleteTextTranslation,
} from "./providers/router";
import {
  type ByokCredentials,
  type Env,
  type FallbackEventRecord,
  type GlossaryEntry,
  type OutputSegment,
  type TranscribeChunkResponse,
  type TranslationCoverage,
  WHISPER_LANG_CODE,
  nextUtcMidnightIso,
  normalizeTargetLang,
  secondsUntilUtcMidnight,
  sha256Short,
  splitLongSegmentsByWords,
} from "./providers/types";

function parseByokHeaders(headers: Headers): ByokCredentials {
  const clean = (name: string): string | undefined => {
    const v = (headers.get(name) || "").trim();
    if (!v || v.length > 256) return undefined;
    return v;
  };
  const cleanRegion = (name: string): string | undefined => {
    const v = (headers.get(name) || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!v || v.length > 32) return undefined;
    return v;
  };
  return {
    groqApiKey: clean("X-Bayan-BYOK-Groq"),
    geminiApiKey: clean("X-Bayan-BYOK-Gemini"),
    azureSpeechKey: clean("X-Bayan-BYOK-Azure-Key"),
    azureSpeechRegion: cleanRegion("X-Bayan-BYOK-Azure-Region"),
    openRouterApiKey: clean("X-Bayan-BYOK-OpenRouter"),
  };
}

function hasAnyByok(byok: ByokCredentials): boolean {
  return Boolean(
    byok.groqApiKey ||
      byok.geminiApiKey ||
      (byok.azureSpeechKey && byok.azureSpeechRegion) ||
      byok.openRouterApiKey,
  );
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true; // Native Android / desktop HTTP clients without Origin header
  const o = origin.toLowerCase();
  if (o === "https://bayan-studio.pages.dev") return true;
  if (/^https:\/\/[a-z0-9-]+\.bayan-studio\.pages\.dev$/.test(o)) return true;
  if (o === "https://localhost" || o === "capacitor://localhost" || o === "ionic://localhost") return true;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) return true;
  return false;
}

function corsHeaders(origin: string | null, apiVersion = "8.4.0"): Record<string, string> {
  const allowed = origin && isOriginAllowed(origin) ? origin : "https://bayan-studio.pages.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Bayan-Requested-With, X-Bayan-Guest-Token, X-Bayan-Session, X-Bayan-Job-Id, X-Bayan-Chunk-Index, X-Bayan-Preferred-Asr, X-Bayan-Asr-Model, X-Bayan-Preferred-Mt, X-Bayan-Mt-Model, X-Bayan-Allow-Fallback, X-Bayan-Gemini-Consent, X-Bayan-OpenRouter-Consent, X-Bayan-BYOK-Groq, X-Bayan-BYOK-Gemini, X-Bayan-BYOK-Azure-Key, X-Bayan-BYOK-Azure-Region, X-Bayan-BYOK-OpenRouter, X-Bayan-Admin-Key, Paddle-Signature, CF-Turnstile-Token",
    "Access-Control-Expose-Headers": "X-Bayan-Guest-Token, Retry-After, X-Bayan-Api-Version",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "X-Bayan-Retention": "provider-disclosed",
    "X-Bayan-Api-Version": apiVersion,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
}

function logSafeTranslationDiag(meta: {
  event: "transcribe_chunk" | "translate_segments";
  source_language: string;
  target_language: string;
  target_locale: string;
  asr_provider?: string | null;
  asr_model?: string | null;
  translation_provider?: string | null;
  translation_model?: string | null;
  status: "completed" | "partial_translation" | "failed";
  error_code?: string | null;
  latency_ms: number;
}): void {
  // Strictly non-PII diagnostic metadata only: never log transcripts, audio bytes, or API keys.
  console.log(JSON.stringify(meta));
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  });
}

async function verifyTurnstileIfConfigured(env: Env, token: string | null, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const form = new URLSearchParams();
    form.set("secret", env.TURNSTILE_SECRET_KEY);
    form.set("response", token);
    if (ip) form.set("remoteip", ip);
    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    const data = (await resp.json()) as { success?: boolean };
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);
    const apiVersion = env.API_VERSION || "8.4.0";
    const clientIp = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await sha256Short(`ip:${clientIp}`);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, apiVersion) });
    }

    if (!isOriginAllowed(origin)) {
      await logSecurityEvent(env, {
        eventType: "origin_rejected",
        ipHash,
        path: url.pathname,
        statusCode: 403,
      });
      return jsonResponse({ code: "FORBIDDEN_ORIGIN", message: "Origin not permitted." }, 403, origin);
    }

    // Global CSRF enforcement on mutating endpoints (exempts HMAC-verified Paddle webhooks)
    if (url.pathname !== "/v1/billing/webhooks/paddle") {
      const csrfCheck = verifyCsrfProtection(request, isOriginAllowed);
      if (!csrfCheck.ok) {
        await logSecurityEvent(env, {
          eventType: "csrf_rejected",
          ipHash,
          path: url.pathname,
          statusCode: 403,
        });
        return jsonResponse(
          { code: "CSRF_REJECTED", message: csrfCheck.reason || "Cross-site mutation rejected." },
          403,
          origin,
        );
      }
    }

    const dailyBudget = Number(env.DAILY_NEURON_BUDGET || "9200");
    const groqDailySecBudget = Number(env.GROQ_DAILY_AUDIO_SEC_BUDGET || "26000");
    const azureMonthlySecBudget = Number(env.AZURE_MONTHLY_AUDIO_SEC_BUDGET || "16500");
    const openRouterDailyReqBudget = Number(env.OPENROUTER_DAILY_REQ_BUDGET || "45");
    const maxChunkBytes = Number(env.MAX_CHUNK_BYTES || String(4 * 1024 * 1024));
    const maxChunkDuration = Number(env.MAX_CHUNK_DURATION_SEC || "95");
    const maxJobDuration = Number(env.MAX_JOB_DURATION_SEC || "660");
    const maxSessionPerDay = Number(env.MAX_SESSION_CHUNKS_PER_DAY || "40");
    const maxIpPerHour = Number(env.MAX_IP_CHUNKS_PER_HOUR || "60");

    const buildQuotaCtx = async (): Promise<QuotaBudgetContext> => {
      const q = await getDailyQuotaState(env);
      return {
        cloudflareNeuronsUsed: q.cloudflareNeuronsUsed,
        cloudflareNeuronBudget: dailyBudget,
        groqAudioSecUsed: q.groqAudioSecUsed,
        groqAudioSecBudget: groqDailySecBudget,
        azureMonthlyAudioSecUsed: q.azureMonthlyAudioSecUsed,
        azureMonthlyAudioSecBudget: azureMonthlySecBudget,
        openRouterDailyReqs: q.openRouterDailyReqs,
        openRouterDailyReqBudget: openRouterDailyReqBudget,
      };
    };

    // ----------------------------------------------------------------
    // GET /v1/version — Single-source API version metadata for update & compatibility checks
    // ----------------------------------------------------------------
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/v1/version") {
      return jsonResponse(
        {
          status: "ok",
          api_version: apiVersion,
          min_compatible_client: "8.0.0",
          translation_completeness_enforced: true,
        },
        200,
        origin,
      );
    }

    // ----------------------------------------------------------------
    // GET / or /v1/health — Full V6 infrastructure & free quota status
    // ----------------------------------------------------------------
    if ((request.method === "GET" || request.method === "HEAD") && (url.pathname === "/" || url.pathname === "/v1/health")) {
      const qCtx = await buildQuotaCtx();
      const overall = computeOverallUserStatus(env, qCtx);
      const providers = getAllProviderHealth(env, qCtx);
      const pctUsed = Math.min(100, Number(((qCtx.cloudflareNeuronsUsed / dailyBudget) * 100).toFixed(1)));
      const groqConfigured = Boolean(env.GROQ_API_KEY);

      const payload = {
        status: overall.status === "daily_free_capacity_exhausted" ? "quota_exhausted" : "ok",
        user_status: overall.status,
        user_message: overall.message,
        version: apiVersion,
        asr_provider: overall.activeAsrProvider,
        asr_model: groqConfigured
          ? "whisper-large-v3-turbo"
          : (env.PRIMARY_ASR_MODEL || "@cf/openai/whisper-large-v3-turbo"),
        translation_model: env.PRIMARY_MT_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct",
        fallback_translation_model: env.FALLBACK_MT_MODEL || "@cf/meta/m2m100-1.2b",
        infrastructure: {
          frontend: "Cloudflare Pages Free",
          backend: "Cloudflare Workers Free",
          database: env.DB ? "Cloudflare D1 Free (connected)" : "In-memory/KV fallback",
          object_storage: "Disabled (R2 requires payment method; user videos remain 100% local on device)",
        },
        providers: providers.map((p) => ({
          id: p.id,
          display_name: p.display_name,
          configured: p.configured,
          live_active: p.live_active,
          status: p.status,
          zero_data_retention: p.privacy.zero_data_retention,
          requires_training_consent: p.privacy.requires_training_consent,
        })),
        turnstile_required: Boolean(env.TURNSTILE_SECRET_KEY),
        limits: {
          max_chunk_bytes: maxChunkBytes,
          max_chunk_duration_sec: maxChunkDuration,
          max_job_duration_sec: maxJobDuration,
          max_session_chunks_per_day: maxSessionPerDay,
        },
        quota: {
          daily_neurons_used: qCtx.cloudflareNeuronsUsed,
          daily_neuron_budget: dailyBudget,
          daily_pct_used: pctUsed,
          groq_audio_sec_used: qCtx.groqAudioSecUsed,
          groq_audio_sec_budget: groqDailySecBudget,
          azure_monthly_audio_sec_used: qCtx.azureMonthlyAudioSecUsed,
          azure_monthly_audio_sec_budget: azureMonthlySecBudget,
          openrouter_daily_reqs_used: qCtx.openRouterDailyReqs,
          openrouter_daily_req_budget: openRouterDailyReqBudget,
          resets_at_utc: nextUtcMidnightIso(),
        },
        byok_supported: true,
        privacy: {
          video_uploaded: false,
          audio_only: true,
          byok_keys_persisted_on_server: false,
          retention:
            "Zero Data Retention on Cloudflare Workers AI; audio is discarded immediately after inference and never used for model training. Google Gemini Free and OpenRouter Free are strictly disabled unless explicitly opted in. Optional BYOK personal keys are never saved or logged.",
        },
      };

      if (request.method === "HEAD") {
        return new Response(null, { status: 200, headers: corsHeaders(origin) });
      }
      return jsonResponse(payload, 200, origin);
    }

    // ----------------------------------------------------------------
    // GET /v1/providers — Full provider capability, privacy & quota details
    // ----------------------------------------------------------------
    if (request.method === "GET" && url.pathname === "/v1/providers") {
      const qCtx = await buildQuotaCtx();
      const pctUsed = Math.min(100, Number(((qCtx.cloudflareNeuronsUsed / dailyBudget) * 100).toFixed(1)));
      const overall = computeOverallUserStatus(env, qCtx);
      return jsonResponse(
        {
          version: apiVersion,
          auto_active_asr_provider: overall.activeAsrProvider,
          auto_active_mt_provider:
            qCtx.cloudflareNeuronsUsed / dailyBudget >= 0.8 && Boolean(env.GROQ_API_KEY?.trim())
              ? "groq_speech_api"
              : "cloudflare_workers_ai",
          routing_strategy:
            "user_selected_or_auto(byok_opt_in -> groq_primary_when_configured -> cloudflare_workers_ai_zdr -> azure_speech_f0_monthly_wav_60s -> optional_consented_gemini_or_openrouter)",
          zero_cost_policy: "No automatic paid fallbacks. Hard-stopped on free quotas until UTC/monthly reset.",
          quota: {
            daily_neurons_used: qCtx.cloudflareNeuronsUsed,
            daily_neuron_budget: dailyBudget,
            daily_pct_used: pctUsed,
            groq_audio_sec_used: qCtx.groqAudioSecUsed,
            groq_audio_sec_budget: groqDailySecBudget,
            azure_monthly_audio_sec_used: qCtx.azureMonthlyAudioSecUsed,
            azure_monthly_audio_sec_budget: azureMonthlySecBudget,
            openrouter_daily_reqs_used: qCtx.openRouterDailyReqs,
            openrouter_daily_req_budget: openRouterDailyReqBudget,
            resets_at_utc: nextUtcMidnightIso(),
          },
          byok: {
            supported: true,
            required_for_normal_use: false,
            server_storage: "none (request-scoped memory only; never saved in D1/KV or logged)",
            accepted_headers: [
              "X-Bayan-BYOK-Groq",
              "X-Bayan-BYOK-Gemini",
              "X-Bayan-BYOK-Azure-Key",
              "X-Bayan-BYOK-Azure-Region",
              "X-Bayan-BYOK-OpenRouter",
            ],
          },
          providers: getAllProviderHealth(env, qCtx),
          experimental_one_time_credit_providers: [
            {
              id: "deepgram_nova_3_direct",
              classification: "B_one_time_promotional_credit",
              credit: "$200 initial free credit (non-recurring)",
              note: "Benchmarking only; Cloudflare-hosted @cf/deepgram/nova-3 failed non-English benchmark (100%-258% WER on Arabic/Urdu/Persian/Bengali).",
            },
            {
              id: "assemblyai_trial",
              classification: "B_one_time_promotional_credit",
              credit: "$50 initial trial credit (non-recurring)",
              note: "Benchmarking only; not a permanent recurring free production tier.",
            },
          ],
          excluded_providers: [
            { id: "azure_ai_foundry_payg", reason: "Serverless Foundry model deployments are Pay-As-You-Go and require an explicit resource endpoint + model deployment + verified free non-billed allowance; disabled for public production under strict $0 policy." },
            { id: "deepl_api_free", reason: "Retired for new accounts (replaced by one-time non-resetting 1M char Developer credit)." },
            { id: "huggingface_zerogpu", reason: "Very small free daily GPU quota (5 min/day Spaces) — unsuitable as public backend." },
            { id: "nvidia_nim_free", reason: "Developer prototype license forbids public end-user production inference." },
            { id: "cf_deepgram_nova_3_non_english", reason: "Empirically rejected ar/ur/fa/bn/tr (HTTP 400) and scored 100%-258% WER under multi mode while costing 10.1x more Neurons/min than Whisper Turbo." },
          ],
        },
        200,
        origin,
      );
    }

    // ----------------------------------------------------------------
    // GET /v1/stats — Aggregate non-PII public telemetry from D1
    // ----------------------------------------------------------------
    if (request.method === "GET" && url.pathname === "/v1/stats") {
      const stats = await getPublicStats(env);
      return jsonResponse(stats, 200, origin);
    }

    // ----------------------------------------------------------------
    // V8.3 SIGNED ANONYMOUS GUEST SESSION & AUTHORITATIVE DAILY USAGE
    // ----------------------------------------------------------------
    if ((request.method === "POST" || request.method === "GET") && url.pathname === "/v1/guest/session") {
      const existingGuest = await resolveVerifiedGuestFromRequest(env, request);
      if (existingGuest) {
        const daily = await getDailyUsageSnapshot(env, {
          identityKey: `guest:${existingGuest.guestHash}`,
          identityType: "guest",
          planId: "guest",
        });
        return jsonResponse(
          {
            guest_token: existingGuest.token,
            expires_at_sec: existingGuest.expiresAtSec,
            daily_usage: daily,
          },
          200,
          origin,
          {
            "Set-Cookie": buildGuestCookieHeader(existingGuest.token, request),
            "X-Bayan-Guest-Token": existingGuest.token,
          },
        );
      }
      const rl = await consumeRateLimit(env, `rl:guest_mint:${ipHash}`, 25, 3600, 0);
      if (!rl.allowed) {
        await logSecurityEvent(env, {
          eventType: "rate_limit_triggered",
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "guest_mint" },
        });
        return jsonResponse(
          {
            code: "RATE_LIMITED",
            message: "Too many anonymous session requests from this network. Please wait and retry.",
            retry_after_sec: rl.retryAfterSec,
          },
          429,
          origin,
          { "Retry-After": String(rl.retryAfterSec) },
        );
      }
      const minted = await mintSignedGuestToken(env);
      const daily = await getDailyUsageSnapshot(env, {
        identityKey: `guest:${minted.guestHash}`,
        identityType: "guest",
        planId: "guest",
      });
      return jsonResponse(
        {
          guest_token: minted.token,
          expires_at_sec: minted.expiresAtSec,
          daily_usage: daily,
        },
        201,
        origin,
        {
          "Set-Cookie": buildGuestCookieHeader(minted.token, request),
          "X-Bayan-Guest-Token": minted.token,
        },
      );
    }

    if (request.method === "GET" && url.pathname === "/v1/usage/daily") {
      const authUser = await authenticateRequest(env, request);
      if (authUser) {
        const daily = await getDailyUsageSnapshot(env, {
          identityKey: `user:${authUser.user_id}`,
          identityType: "account",
          planId: authUser.plan_id,
          userId: authUser.user_id,
        });
        return jsonResponse({ authenticated: true, daily_usage: daily }, 200, origin);
      }
      let guest = await resolveVerifiedGuestFromRequest(env, request);
      let extraHeaders: Record<string, string> = {};
      if (!guest) {
        guest = await mintSignedGuestToken(env);
        extraHeaders = {
          "Set-Cookie": buildGuestCookieHeader(guest.token, request),
          "X-Bayan-Guest-Token": guest.token,
        };
      }
      const daily = await getDailyUsageSnapshot(env, {
        identityKey: `guest:${guest.guestHash}`,
        identityType: "guest",
        planId: "guest",
      });
      return jsonResponse({ authenticated: false, guest_token: guest.token, daily_usage: daily }, 200, origin, extraHeaders);
    }

    // ----------------------------------------------------------------
    // V8.3 PUBLIC PLANS & CUSTOMER-FIRST DAILY QUOTAS (Zero Live Billing Until Owner Approval)
    // ----------------------------------------------------------------
    if (request.method === "GET" && url.pathname === "/v1/plans") {
      const plans = await listAllDailyPlans(env);
      const paddleLive = Boolean(
        env.PADDLE_WEBHOOK_SECRET?.trim() && (env.PADDLE_ENVIRONMENT || "").toLowerCase() === "production",
      );
      return jsonResponse(
        {
          version: apiVersion,
          billing_provider: "paddle",
          billing_status: paddleLive ? "live" : "sandbox_pending_owner_approval",
          checkout_live: paddleLive,
          zero_paid_fallback_guarantee: true,
          daily_reset_utc: nextUtcMidnightIso(),
          daily_reset_bst_label: "06:00 AM BST (Bangladesh, UTC+6)",
          usage_policy_summary:
            "1 processing minute = 60 s of source audio counted once per successful job (ASR + translation combined). Failed jobs and retries are never charged.",
          capacity_disclosure:
            "Live shared free cloud allowances (30 min/day Guest, 60 min/day Free Account) are bounded by current $0 Groq + Cloudflare Workers AI daily pools. Target 150/300 min/day hosted limits activate once dedicated cloud inference capacity is funded; local MP4 export, session BYOK, and Desktop offline AI remain unlimited.",
          plans,
        },
        200,
        origin,
      );
    }

    // ----------------------------------------------------------------
    // V8.3 HARDENED USER ACCOUNTS & AUTHENTICATION
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/auth/register") {
      const rl = await consumeRateLimit(env, `rl:register:${ipHash}`, 5, 3600, 1800);
      if (!rl.allowed) {
        await logSecurityEvent(env, {
          eventType: "rate_limit_triggered",
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "register" },
        });
        return jsonResponse(
          {
            code: "RATE_LIMITED",
            message: "Too many account registrations from this network. Please wait before trying again.",
            retry_after_sec: rl.retryAfterSec,
          },
          429,
          origin,
          { "Retry-After": String(rl.retryAfterSec) },
        );
      }
      const parsed = await readBoundedJson<{ email?: string; password?: string; display_name?: string }>(request, 16_384);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const body = parsed.data;
      const res = await registerUser(
        env,
        String(body.email || ""),
        String(body.password || ""),
        String(body.display_name || ""),
        request.headers.get("User-Agent") || "",
      );
      if (!res.ok) {
        return jsonResponse({ code: res.code, message: res.message }, res.status, origin);
      }
      await recordProductEvent(env, "account_registered", res.user.user_id, res.user.plan_id);
      const usage = await getAccountUsage(env, res.user);
      return jsonResponse(
        { authenticated: true, user: res.user, token: res.token, usage },
        201,
        origin,
        { "Set-Cookie": buildSessionCookie(res.token, 14 * 86400, request) },
      );
    }

    if (request.method === "POST" && url.pathname === "/v1/auth/login") {
      const ipRl = await consumeRateLimit(env, `rl:login_ip:${ipHash}`, 12, 900, 900);
      if (!ipRl.allowed) {
        await logSecurityEvent(env, {
          eventType: "auth_login_locked",
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "ip" },
        });
        return jsonResponse(
          {
            code: "LOGIN_RATE_LIMITED",
            message: "Too many login attempts from this network. Please wait 15 minutes and try again.",
            retry_after_sec: ipRl.retryAfterSec,
          },
          429,
          origin,
          { "Retry-After": String(ipRl.retryAfterSec) },
        );
      }
      const parsed = await readBoundedJson<{ email?: string; password?: string }>(request, 16_384);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const body = parsed.data;
      const emailKey = await sha256Short(`em:${String(body.email || "").trim().toLowerCase()}`);
      const pairBucket = `rl:login_fail:${ipHash}:${emailKey}`;
      const priorToken = extractAuthToken(request);
      const res = await loginUser(
        env,
        String(body.email || ""),
        String(body.password || ""),
        request.headers.get("User-Agent") || "",
        priorToken,
      );
      if (!res.ok) {
        const failRl = await consumeRateLimit(env, pairBucket, 5, 900, 900);
        await logSecurityEvent(env, {
          eventType: failRl.locked ? "auth_login_locked" : "auth_login_failed",
          actorHash: emailKey,
          ipHash,
          path: url.pathname,
          statusCode: failRl.allowed ? res.status : 429,
          detail: { attempts: failRl.count },
        });
        if (!failRl.allowed) {
          return jsonResponse(
            {
              code: "ACCOUNT_LOGIN_LOCKED",
              message: "Too many failed sign-in attempts. Wait 15 minutes before retrying.",
              retry_after_sec: failRl.retryAfterSec,
            },
            429,
            origin,
            { "Retry-After": String(failRl.retryAfterSec) },
          );
        }
        return jsonResponse({ code: res.code, message: res.message }, res.status, origin);
      }
      await clearRateLimitBucket(env, pairBucket);
      await recordProductEvent(env, "return_visit", res.user.user_id, res.user.plan_id);
      const usage = await getAccountUsage(env, res.user);
      return jsonResponse(
        { authenticated: true, user: res.user, token: res.token, usage },
        200,
        origin,
        { "Set-Cookie": buildSessionCookie(res.token, 14 * 86400, request) },
      );
    }

    if (request.method === "POST" && url.pathname === "/v1/auth/logout") {
      await logoutSession(env, request);
      return jsonResponse({ ok: true }, 200, origin, { "Set-Cookie": buildSessionCookie("", 0, request) });
    }

    if (request.method === "POST" && url.pathname === "/v1/auth/logout-all") {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in required." }, 401, origin);
      const revoked = await logoutAllSessions(env, user.user_id);
      await logSecurityEvent(env, {
        eventType: "auth_logout_all",
        actorHash: `user:${user.user_id}`,
        ipHash,
        path: url.pathname,
        statusCode: 200,
        detail: { revoked },
      });
      return jsonResponse({ ok: true, revoked_sessions: revoked }, 200, origin, {
        "Set-Cookie": buildSessionCookie("", 0, request),
      });
    }

    if (request.method === "POST" && url.pathname === "/v1/auth/password-reset-request") {
      const rl = await consumeRateLimit(env, `rl:pwd_reset:${ipHash}`, 3, 3600, 1800);
      if (!rl.allowed) {
        await logSecurityEvent(env, {
          eventType: "rate_limit_triggered",
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "pwd_reset" },
        });
        return jsonResponse(
          { code: "RATE_LIMITED", message: "Too many password reset requests. Wait before trying again.", retry_after_sec: rl.retryAfterSec },
          429,
          origin,
          { "Retry-After": String(rl.retryAfterSec) },
        );
      }
      const parsed = await readBoundedJson<{ email?: string }>(request, 8_192);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const res = await createPasswordResetRequest(env, String(parsed.data.email || ""));
      return jsonResponse(
        {
          ok: true,
          message:
            "If an account exists for that email, a time-limited reset token has been generated. Outbound transactional email delivery will activate once a custom domain email sender is configured.",
          ...res,
        },
        200,
        origin,
      );
    }

    if (request.method === "GET" && url.pathname === "/v1/auth/me") {
      const user = await authenticateRequest(env, request);
      if (!user) {
        const guestPlan = await getPlanDailyEntitlement(env, "guest");
        const guest = await resolveVerifiedGuestFromRequest(env, request);
        const guestDaily = guest
          ? await getDailyUsageSnapshot(env, {
              identityKey: `guest:${guest.guestHash}`,
              identityType: "guest",
              planId: "guest",
            })
          : null;
        return jsonResponse(
          { authenticated: false, user: null, plan: guestPlan, usage: null, daily_usage: guestDaily },
          200,
          origin,
        );
      }
      const [usage, plan] = await Promise.all([getAccountUsage(env, user), getPlanDailyEntitlement(env, user.plan_id)]);
      return jsonResponse({ authenticated: true, user, plan, usage, daily_usage: usage.daily || null }, 200, origin);
    }

    if (request.method === "PATCH" && url.pathname === "/v1/account") {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in required." }, 401, origin);
      const parsed = await readBoundedJson<{
        display_name?: string;
        cloud_sync_enabled?: boolean;
        current_password?: string;
        new_password?: string;
      }>(request, 16_384);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      // Strictly whitelist mutable account fields — prevents mass-assignment of plan_id / role / quotas
      const safePatch = {
        display_name: typeof parsed.data.display_name === "string" ? parsed.data.display_name : undefined,
        cloud_sync_enabled: typeof parsed.data.cloud_sync_enabled === "boolean" ? parsed.data.cloud_sync_enabled : undefined,
        current_password: typeof parsed.data.current_password === "string" ? parsed.data.current_password : undefined,
        new_password: typeof parsed.data.new_password === "string" ? parsed.data.new_password : undefined,
      };
      const res = await updateAccountSettings(env, user.user_id, safePatch, request.headers.get("User-Agent") || "");
      if (!res.ok) return jsonResponse({ code: res.code, message: res.message }, res.status, origin);
      const usage = await getAccountUsage(env, res.user);
      if (res.passwordChanged && res.newToken) {
        await logSecurityEvent(env, {
          eventType: "auth_password_changed",
          actorHash: `user:${user.user_id}`,
          ipHash,
          path: url.pathname,
          statusCode: 200,
        });
        return jsonResponse(
          { user: res.user, usage, token: res.newToken, sessions_rotated: true },
          200,
          origin,
          { "Set-Cookie": buildSessionCookie(res.newToken, 14 * 86400, request) },
        );
      }
      return jsonResponse({ user: res.user, usage }, 200, origin);
    }

    if (request.method === "GET" && url.pathname === "/v1/account/export") {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in required." }, 401, origin);
      const exported = await exportFullUserData(env, user);
      return jsonResponse(exported, 200, origin, {
        "Content-Disposition": `attachment; filename="bayan-studio-account-export.json"`,
      });
    }

    if (request.method === "DELETE" && url.pathname === "/v1/account") {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in required." }, 401, origin);
      await deleteUserAccount(env, user.user_id);
      return jsonResponse({ deleted: true }, 200, origin, { "Set-Cookie": buildSessionCookie("", 0, request) });
    }

    // ----------------------------------------------------------------
    // V7 STRICTLY ISOLATED ACCOUNT PROJECTS (Opt-In Cloud Sync; Zero Video Storage)
    // ----------------------------------------------------------------
    if (url.pathname === "/v1/account/projects" || url.pathname.startsWith("/v1/account/projects/")) {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in required to access account projects." }, 401, origin);

      if (request.method === "GET" && url.pathname === "/v1/account/projects") {
        const projects = await listUserProjects(env, user.user_id);
        return jsonResponse({ cloud_sync_enabled: user.cloud_sync_enabled, projects }, 200, origin);
      }

      const rest = url.pathname.slice("/v1/account/projects/".length);
      const isDuplicate = rest.endsWith("/duplicate");
      const rawId = isDuplicate ? rest.slice(0, -"/duplicate".length) : rest;
      const projectId = rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      if (!projectId) return jsonResponse({ code: "INVALID_PROJECT_ID", message: "Missing project ID." }, 400, origin);

      if (request.method === "POST" && isDuplicate) {
        const dup = await duplicateUserProject(env, user, projectId);
        if (!dup.ok) return jsonResponse({ code: dup.code, message: dup.message }, dup.status, origin);
        return jsonResponse(dup, 201, origin);
      }

      if (request.method === "GET") {
        const proj = await getUserProjectById(env, user.user_id, projectId);
        if (!proj) return jsonResponse({ code: "NOT_FOUND", message: "Project not found." }, 404, origin);
        return jsonResponse({ project: proj }, 200, origin);
      }

      if (request.method === "PUT") {
        const parsed = await readBoundedJson<{
          title?: string;
          source_language?: string;
          target_language?: string;
          duration_sec?: number;
          caption_count?: number;
          asr_provider?: string;
          translation_provider?: string;
          style?: unknown;
          segments?: unknown;
        }>(request, 327_680);
        if (!parsed.ok) {
          return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
        }
        const body = parsed.data;
        const res = await upsertUserProject(env, user, {
          projectId,
          title: String(body.title || "Untitled Project"),
          sourceLanguage: String(body.source_language || "auto"),
          targetLanguage: String(body.target_language || "en"),
          durationSec: Number(body.duration_sec || 0) || 0,
          captionCount: Number(body.caption_count || 0) || 0,
          asrProvider: body.asr_provider ? String(body.asr_provider).slice(0, 64) : null,
          translationProvider: body.translation_provider ? String(body.translation_provider).slice(0, 64) : null,
          styleJson: JSON.stringify(body.style || {}),
          segmentsJson: JSON.stringify(Array.isArray(body.segments) ? body.segments.slice(0, 500) : []),
        });
        if (!res.ok) return jsonResponse({ code: res.code, message: res.message }, res.status, origin);
        return jsonResponse({ saved: true, project_id: projectId }, 200, origin);
      }

      if (request.method === "PATCH") {
        const parsed = await readBoundedJson<{ title?: string }>(request, 8_192);
        if (!parsed.ok) {
          return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
        }
        const ok = await renameUserProject(env, user.user_id, projectId, String(parsed.data.title || ""));
        if (!ok) return jsonResponse({ code: "NOT_FOUND", message: "Project not found or invalid title." }, 404, origin);
        return jsonResponse({ updated: true, project_id: projectId }, 200, origin);
      }

      if (request.method === "DELETE") {
        const deleted = await deleteUserProject(env, user.user_id, projectId);
        if (!deleted) return jsonResponse({ code: "NOT_FOUND", message: "Project not found." }, 404, origin);
        return jsonResponse({ deleted: true, project_id: projectId }, 200, origin);
      }
    }

    // ----------------------------------------------------------------
    // V8.3 PADDLE BILLING SANDBOX CHECKOUT PREVIEW & VERIFIED WEBHOOK
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/billing/checkout-preview") {
      const user = await authenticateRequest(env, request);
      if (!user) return jsonResponse({ code: "UNAUTHORIZED", message: "Sign in to preview upgrade plans." }, 401, origin);
      const parsed = await readBoundedJson<{ plan_id?: string; interval?: "monthly" | "annual" }>(request, 8_192);
      const body = parsed.ok ? parsed.data : {};
      const planId = body.plan_id === "pro" ? "pro" : body.plan_id === "credit_pack" ? "credit_pack" : "creator";
      const plan = await getPlanDailyEntitlement(env, planId);
      await recordProductEvent(env, "upgrade_interest", user.user_id, user.plan_id, { target_plan: planId });
      return jsonResponse(
        {
          checkout_live: plan.active_for_checkout,
          billing_provider: "paddle",
          environment: (env.PADDLE_ENVIRONMENT || "sandbox").toLowerCase(),
          plan,
          message: plan.active_for_checkout
            ? "Paddle checkout ready."
            : "Paid plans and one-time credit packs are in pre-launch preview while Merchant-of-Record approval is pending. No payment is collected today.",
        },
        200,
        origin,
      );
    }

    if (request.method === "POST" && url.pathname === "/v1/billing/webhooks/paddle") {
      const secret = (env.PADDLE_WEBHOOK_SECRET || "").trim();
      if (!secret) {
        return jsonResponse(
          { code: "WEBHOOK_NOT_CONFIGURED", message: "Paddle webhook secret is not configured (sandbox pending owner approval)." },
          503,
          origin,
        );
      }
      const rawRes = await readBoundedBytes(request, 65_536);
      if (!rawRes.ok) {
        return jsonResponse({ code: "PAYLOAD_TOO_LARGE", message: "Webhook payload too large." }, 413, origin);
      }
      const rawBody = new TextDecoder().decode(rawRes.bytes);
      const sigCheck = await verifyPaddleSignature(secret, request.headers.get("Paddle-Signature"), rawBody);
      if (!sigCheck.valid) {
        await logSecurityEvent(env, {
          eventType: "webhook_invalid",
          ipHash,
          path: url.pathname,
          statusCode: 401,
          detail: { reason: (sigCheck.reason || "invalid").slice(0, 48) },
        });
        return jsonResponse({ code: "INVALID_SIGNATURE", message: sigCheck.reason || "Invalid signature." }, 401, origin);
      }
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        return jsonResponse({ code: "INVALID_JSON", message: "Invalid webhook JSON." }, 400, origin);
      }
      const result = await processPaddleWebhookEvent(env, payload);
      return jsonResponse(result, 200, origin);
    }

    // ----------------------------------------------------------------
    // V8.3 RATE-LIMITED PRIVACY-SAFE ANALYTICS, FEEDBACK & OWNER SECURITY OVERVIEW
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/events") {
      const rl = await consumeRateLimit(env, `rl:events:${ipHash}`, 120, 3600, 0);
      if (!rl.allowed) {
        return jsonResponse({ code: "RATE_LIMITED", message: "Event rate limit exceeded." }, 429, origin, {
          "Retry-After": String(rl.retryAfterSec),
        });
      }
      const parsed = await readBoundedJson<{ event?: string; meta?: Record<string, string | number | boolean> }>(request, 8_192);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const evName = String(parsed.data.event || "").trim();
      if (!ALLOWED_PRODUCT_EVENTS.has(evName)) {
        return jsonResponse({ code: "INVALID_EVENT", message: "Event name not allowlisted." }, 400, origin);
      }
      const user = await authenticateRequest(env, request);
      const guest = user ? null : await resolveVerifiedGuestFromRequest(env, request);
      const actor = user ? user.user_id : guest ? guest.guestHash : ipHash;
      await recordProductEvent(env, evName, actor, user ? user.plan_id : "guest", parsed.data.meta);
      if (evName === "mp4_exported" && user) {
        await recordAccountUsage(env, user.user_id, { exports: 1 });
      }
      return jsonResponse({ recorded: true }, 200, origin);
    }

    if (request.method === "POST" && url.pathname === "/v1/feedback") {
      const rl = await consumeRateLimit(env, `rl:feedback:${ipHash}`, 6, 3600, 1800);
      if (!rl.allowed) {
        await logSecurityEvent(env, {
          eventType: "rate_limit_triggered",
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "feedback" },
        });
        return jsonResponse(
          { code: "RATE_LIMITED", message: "Too many feedback submissions. Please wait before submitting again.", retry_after_sec: rl.retryAfterSec },
          429,
          origin,
          { "Retry-After": String(rl.retryAfterSec) },
        );
      }
      const parsed = await readBoundedJson<{ category?: string; message?: string; contact_email?: string; page_path?: string }>(request, 12_288);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const body = parsed.data;
      const res = await recordFeedbackSubmission(
        env,
        String(body.category || "general"),
        String(body.message || ""),
        body.contact_email ? String(body.contact_email) : undefined,
        body.page_path ? String(body.page_path) : "/",
      );
      if (!res.ok) return jsonResponse({ code: "INVALID_FEEDBACK", message: res.error }, 400, origin);
      return jsonResponse({ submitted: true, message: "Thank you — your feedback was recorded." }, 201, origin);
    }

    if (request.method === "GET" && (url.pathname === "/v1/admin/overview" || url.pathname === "/v1/admin/security")) {
      const adminSecret = (env.ADMIN_DASHBOARD_KEY || "").trim();
      if (!adminSecret) {
        return jsonResponse({ code: "ADMIN_KEY_NOT_CONFIGURED", message: "Admin dashboard key is not configured." }, 503, origin);
      }
      const adminFailBucket = `rl:admin_fail:${ipHash}`;
      const provided = (request.headers.get("X-Bayan-Admin-Key") || "").trim();
      const [hA, hB] = await Promise.all([sha256Hex(provided), sha256Hex(adminSecret)]);
      if (!provided || !constantTimeEqualHex(hA, hB)) {
        const failRl = await consumeRateLimit(env, adminFailBucket, 5, 900, 1800);
        await logSecurityEvent(env, {
          eventType: "admin_auth_failed",
          ipHash,
          path: url.pathname,
          statusCode: failRl.allowed ? 401 : 429,
          detail: { attempts: failRl.count },
        });
        if (!failRl.allowed) {
          return jsonResponse(
            { code: "ADMIN_LOCKED", message: "Too many failed admin authentication attempts.", retry_after_sec: failRl.retryAfterSec },
            429,
            origin,
            { "Retry-After": String(failRl.retryAfterSec) },
          );
        }
        return jsonResponse({ code: "UNAUTHORIZED", message: "Invalid admin credentials." }, 401, origin);
      }
      await clearRateLimitBucket(env, adminFailBucket);
      await logSecurityEvent(env, {
        eventType: "admin_action",
        actorHash: "admin",
        ipHash,
        path: url.pathname,
        statusCode: 200,
      });
      if (url.pathname === "/v1/admin/security") {
        const secReport = await getAdminSecurityReport(env);
        return jsonResponse(secReport, 200, origin);
      }
      const [overview, secSummary] = await Promise.all([getAdminOverview(env), getAdminSecurityReport(env)]);
      return jsonResponse({ ...overview, security_summary: secSummary }, 200, origin);
    }

    // ----------------------------------------------------------------
    // GET /v1/jobs/:jobId — Strictly Owner-Isolated Job Lookup (Zero IDOR)
    // ----------------------------------------------------------------
    if (request.method === "GET" && url.pathname.startsWith("/v1/jobs/")) {
      const authUser = await authenticateRequest(env, request);
      const guest = authUser ? null : await resolveVerifiedGuestFromRequest(env, request);
      if (!authUser && !guest) {
        await logSecurityEvent(env, {
          eventType: "idor_denied",
          ipHash,
          path: "/v1/jobs/:id",
          statusCode: 401,
          detail: { reason: "unauthenticated" },
        });
        return jsonResponse({ code: "UNAUTHORIZED", message: "Valid account session or signed guest token required." }, 401, origin);
      }
      const callerOwnerKey = authUser ? `user:${authUser.user_id}` : `guest:${guest!.guestHash}`;
      const jobId = url.pathname.slice("/v1/jobs/".length).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      if (!jobId) return jsonResponse({ code: "INVALID_JOB_ID", message: "Missing job ID." }, 400, origin);

      const ownerKey = await getJobOwner(env, jobId);
      if (!ownerKey || ownerKey !== callerOwnerKey) {
        await logSecurityEvent(env, {
          eventType: "idor_denied",
          actorHash: callerOwnerKey,
          ipHash,
          path: "/v1/jobs/:id",
          statusCode: 404,
          detail: { reason: "owner_mismatch" },
        });
        return jsonResponse({ code: "JOB_NOT_FOUND", message: "Job record not found." }, 404, origin);
      }
      const record = await getJobRecord(env, jobId);
      if (!record) return jsonResponse({ code: "JOB_NOT_FOUND", message: "Job record not found." }, 404, origin);
      return jsonResponse(record, 200, origin);
    }

    // ----------------------------------------------------------------
    // Strictly Isolated D1 Subtitle-Project Metadata Sync (Signed Guest Token or Auth User Only)
    // ----------------------------------------------------------------
    if (url.pathname === "/v1/projects" || url.pathname.startsWith("/v1/projects/")) {
      const authUser = await authenticateRequest(env, request);
      const guest = authUser ? null : await resolveVerifiedGuestFromRequest(env, request);
      if (!authUser && !guest) {
        await logSecurityEvent(env, {
          eventType: "guest_token_invalid",
          ipHash,
          path: url.pathname,
          statusCode: 401,
        });
        return jsonResponse(
          { code: "GUEST_TOKEN_REQUIRED", message: "Signed guest session token or account authentication required." },
          401,
          origin,
        );
      }
      const sessionHash = authUser ? await sha256Short(`user_proj:${authUser.user_id}`) : guest!.guestHash;

      if (request.method === "GET" && url.pathname === "/v1/projects") {
        const projects = await listSavedProjects(env, sessionHash);
        return jsonResponse({ projects }, 200, origin);
      }

      if (request.method === "PUT" && url.pathname.startsWith("/v1/projects/")) {
        const projectId = url.pathname.slice("/v1/projects/".length).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
        if (!projectId) return jsonResponse({ code: "INVALID_PROJECT_ID", message: "Missing project ID." }, 400, origin);
        const parsed = await readBoundedJson<{
          title?: string;
          source_language?: string;
          target_language?: string;
          duration_sec?: number;
          caption_count?: number;
          style?: unknown;
          segments?: unknown;
        }>(request, 327_680);
        if (!parsed.ok) {
          return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
        }
        const body = parsed.data;
        const saved = await saveProjectMetadata(env, sessionHash, {
          projectId,
          title: String(body.title || "Untitled Project"),
          sourceLanguage: String(body.source_language || "ar"),
          targetLanguage: String(body.target_language || "en"),
          durationSec: Number(body.duration_sec || 0),
          captionCount: Number(body.caption_count || (Array.isArray(body.segments) ? body.segments.length : 0)),
          styleJson: JSON.stringify(body.style || {}),
          segmentsJson: JSON.stringify(Array.isArray(body.segments) ? body.segments.slice(0, 500) : []),
        });
        if (!saved.ok) {
          return jsonResponse({ code: "SYNC_REJECTED", message: saved.error || "Could not save metadata." }, 400, origin);
        }
        return jsonResponse({ status: "saved", project_id: projectId }, 200, origin);
      }

      if (request.method === "DELETE" && url.pathname.startsWith("/v1/projects/")) {
        const projectId = url.pathname.slice("/v1/projects/".length).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
        await deleteSavedProject(env, sessionHash, projectId);
        return jsonResponse({ status: "deleted", project_id: projectId }, 200, origin);
      }
    }

    // ----------------------------------------------------------------
    // Session-scoped preferences in D1 (Signed Guest Token or Auth User Only)
    // ----------------------------------------------------------------
    if (url.pathname === "/v1/preferences") {
      const authUser = await authenticateRequest(env, request);
      const guest = authUser ? null : await resolveVerifiedGuestFromRequest(env, request);
      if (!authUser && !guest) {
        await logSecurityEvent(env, {
          eventType: "guest_token_invalid",
          ipHash,
          path: url.pathname,
          statusCode: 401,
        });
        return jsonResponse(
          { code: "GUEST_TOKEN_REQUIRED", message: "Signed guest session token or account authentication required." },
          401,
          origin,
        );
      }
      const sessionHash = authUser ? await sha256Short(`user_pref:${authUser.user_id}`) : guest!.guestHash;
      if (request.method === "GET") {
        const prefs = await getUserPreferences(env, sessionHash);
        return jsonResponse({ preferences: prefs }, 200, origin);
      }
      if (request.method === "PUT") {
        const parsed = await readBoundedJson<{
          preferred_target_lang?: string;
          preferred_caption_mode?: string;
          theme?: string;
        }>(request, 16_384);
        const body = parsed.ok ? parsed.data : {};
        await saveUserPreferences(env, sessionHash, {
          targetLang: String(body.preferred_target_lang || "en"),
          captionMode: String(body.preferred_caption_mode || "translated"),
          theme: String(body.theme || "dark"),
        });
        return jsonResponse({ status: "saved" }, 200, origin);
      }
    }

    // ----------------------------------------------------------------
    // POST /v1/transcribe-chunk — Hardened ASR + Translation + Daily Quota Reservation/Settlement
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/transcribe-chunk") {
      const reqStart = Date.now();
      const authUser = await authenticateRequest(env, request);
      const verifiedGuest = authUser ? null : await resolveVerifiedGuestFromRequest(env, request);
      if (!authUser && !verifiedGuest) {
        await logSecurityEvent(env, {
          eventType: "guest_token_invalid",
          ipHash,
          path: url.pathname,
          statusCode: 401,
        });
        return jsonResponse(
          {
            code: "GUEST_TOKEN_REQUIRED",
            message: "Signed guest session token or account sign-in required. Call /v1/guest/session first.",
          },
          401,
          origin,
        );
      }
      const identityKey = authUser ? `user:${authUser.user_id}` : `guest:${verifiedGuest!.guestHash}`;
      const identityType: "account" | "guest" = authUser ? "account" : "guest";
      const sessionHash = authUser ? await sha256Short(`u:${authUser.user_id}`) : verifiedGuest!.guestHash;
      const jobId = (request.headers.get("X-Bayan-Job-Id") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const turnstileToken = request.headers.get("CF-Turnstile-Token");
      const geminiConsentHeader = request.headers.get("X-Bayan-Gemini-Consent") === "true";
      const openRouterConsentHeader = request.headers.get("X-Bayan-OpenRouter-Consent") === "true";
      const byok = parseByokHeaders(request.headers);
      const userSuppliedByok = hasAnyByok(byok);

      if (!(await verifyTurnstileIfConfigured(env, turnstileToken, clientIp))) {
        return jsonResponse(
          { code: "CHALLENGE_REQUIRED", user_status: "retry_later", message: "Anti-abuse verification failed. Please retry." },
          403,
          origin,
        );
      }

      const declaredLen = Number(request.headers.get("Content-Length") || "0");
      if (declaredLen > maxChunkBytes + 65_536) {
        await logSecurityEvent(env, {
          eventType: "upload_rejected",
          actorHash: identityKey,
          ipHash,
          path: url.pathname,
          statusCode: 413,
          detail: { reason: "declared_content_length" },
        });
        return jsonResponse(
          {
            code: "PAYLOAD_TOO_LARGE",
            message: `Audio chunk exceeds the ${(maxChunkBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
          },
          413,
          origin,
        );
      }

      let audioBytes: Uint8Array;
      let filename = "chunk.m4a";
      let mimeType = "audio/mp4";
      let sourceLang = "auto";
      let targetLang = "en";
      let offsetSec = 0;
      let declaredDurationSec = 0;
      let chunkIndex = Number(request.headers.get("X-Bayan-Chunk-Index") || "0") || 0;
      let glossaryTerms: GlossaryEntry[] = [];
      let effectiveJobId = jobId;
      let allowGeminiConsent = geminiConsentHeader;
      let allowOpenRouterConsent = openRouterConsentHeader;
      let groqModelOverride: "whisper-large-v3-turbo" | "whisper-large-v3" | undefined;
      let groqDirectTranslate = false;
      let preferredAsrProvider: "auto" | "groq" | "cloudflare" | "qwen" | "azure" | "gemini" | undefined;
      let preferredMtProvider: "auto" | "groq" | "cloudflare" | "gemini" | "openrouter" | "sambanova" | undefined;
      let preferredMtModel: string | undefined;
      let previousContext: string | undefined;
      let asrPrompt: string | undefined;
      let gapRecovery = false;
      let allowFallback = (request.headers.get("X-Bayan-Allow-Fallback") || "").trim().toLowerCase() !== "false";

      // Header defaults (also supports native Android uploads without native code rebuilds)
      const hdrPrefAsr = (request.headers.get("X-Bayan-Preferred-Asr") || "").trim().toLowerCase();
      if (hdrPrefAsr === "openrouter") {
        return jsonResponse(
          {
            code: "INVALID_ASR_PROVIDER",
            message: "OpenRouter Free models are text-only for subtitle translation and do not accept audio transcription.",
          },
          400,
          origin,
        );
      }
      if (hdrPrefAsr === "auto" || hdrPrefAsr === "groq" || hdrPrefAsr === "cloudflare" || hdrPrefAsr === "qwen" || hdrPrefAsr === "azure" || hdrPrefAsr === "gemini") {
        preferredAsrProvider = hdrPrefAsr;
      }
      const hdrAsrModel = (request.headers.get("X-Bayan-Asr-Model") || "").trim();
      if (hdrAsrModel === "whisper-large-v3" || hdrAsrModel === "whisper-large-v3-turbo") {
        groqModelOverride = hdrAsrModel;
      }
      const hdrPrefMt = (request.headers.get("X-Bayan-Preferred-Mt") || "").trim().toLowerCase();
      if (hdrPrefMt === "auto" || hdrPrefMt === "groq" || hdrPrefMt === "cloudflare" || hdrPrefMt === "gemini" || hdrPrefMt === "openrouter" || hdrPrefMt === "sambanova") {
        preferredMtProvider = hdrPrefMt;
      }
      const hdrMtModel = (request.headers.get("X-Bayan-Mt-Model") || "").trim();
      if (hdrMtModel && hdrMtModel !== "auto") {
        preferredMtModel = hdrMtModel.slice(0, 96);
      }

      const ctype = (request.headers.get("Content-Type") || "").toLowerCase();
      try {
        if (ctype.includes("multipart/form-data")) {
          const form = await request.formData();
          const audioField = form.get("audio") as File | string | null;
          if (!audioField || typeof audioField === "string") {
            return jsonResponse({ code: "MISSING_AUDIO", message: "Missing audio file in request." }, 400, origin);
          }
          filename = audioField.name || filename;
          mimeType = audioField.type || mimeType;
          audioBytes = new Uint8Array(await audioField.arrayBuffer());
          sourceLang = String(form.get("source_language") || "auto").trim().toLowerCase();
          targetLang = normalizeTargetLang(String(form.get("target_language") || "en")).code;
          offsetSec = Math.max(0, Number(form.get("offset_sec") || "0") || 0);
          declaredDurationSec = Math.max(0, Number(form.get("duration_sec") || "0") || 0);
          if (form.get("chunk_index") !== null) chunkIndex = Math.max(0, Number(form.get("chunk_index")) || 0);
          if (!effectiveJobId && form.get("job_id")) {
            effectiveJobId = String(form.get("job_id")).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
          }
          if (String(form.get("allow_gemini_free_tier_consent") || "").toLowerCase() === "true") {
            allowGeminiConsent = true;
          }
          if (String(form.get("allow_openrouter_free_consent") || "").toLowerCase() === "true") {
            allowOpenRouterConsent = true;
          }
          if (form.get("allow_fallback") !== null) {
            allowFallback = String(form.get("allow_fallback")).trim().toLowerCase() !== "false";
          }
          const rawGroqModel = String(form.get("groq_model") || form.get("asr_model") || "").trim();
          if (rawGroqModel === "whisper-large-v3" || rawGroqModel === "whisper-large-v3-turbo") {
            groqModelOverride = rawGroqModel;
          }
          if (String(form.get("groq_task") || "").trim().toLowerCase() === "translate") {
            groqDirectTranslate = true;
          }
          const rawPrefAsr = String(form.get("preferred_asr_provider") || form.get("preferred_provider") || "").trim().toLowerCase();
          if (rawPrefAsr === "openrouter") {
            return jsonResponse(
              {
                code: "INVALID_ASR_PROVIDER",
                message: "OpenRouter Free models are text-only for subtitle translation and do not accept audio transcription.",
              },
              400,
              origin,
            );
          }
          if (rawPrefAsr === "auto" || rawPrefAsr === "groq" || rawPrefAsr === "cloudflare" || rawPrefAsr === "qwen" || rawPrefAsr === "azure" || rawPrefAsr === "gemini") {
            preferredAsrProvider = rawPrefAsr;
          }
          const rawPrefMt = String(form.get("preferred_translation_provider") || form.get("preferred_mt_provider") || "").trim().toLowerCase();
          if (rawPrefMt === "auto" || rawPrefMt === "groq" || rawPrefMt === "cloudflare" || rawPrefMt === "gemini" || rawPrefMt === "openrouter" || rawPrefMt === "sambanova") {
            preferredMtProvider = rawPrefMt;
          }
          const rawPrevCtx = String(form.get("previous_context") || "").trim();
          if (rawPrevCtx) previousContext = rawPrevCtx.slice(0, 480);
          const rawAsrPrompt = String(form.get("asr_prompt") || "").trim();
          if (rawAsrPrompt) asrPrompt = rawAsrPrompt.slice(0, 320);
          if (String(form.get("gap_recovery") || "").trim().toLowerCase() === "true") {
            gapRecovery = true;
          }
          const rawMtModel = String(form.get("translation_model") || form.get("mt_model") || "").trim();
          if (rawMtModel && rawMtModel !== "auto") {
            preferredMtModel = rawMtModel.slice(0, 96);
          }
          const rawGloss = form.get("glossary_json");
          if (typeof rawGloss === "string" && rawGloss.trim()) {
            try {
              const g = JSON.parse(rawGloss);
              if (Array.isArray(g)) glossaryTerms = g;
            } catch {
              /* ignore malformed glossary */
            }
          }
        } else {
          const rawAudio = await readBoundedBytes(request, maxChunkBytes);
          if (!rawAudio.ok) {
            await logSecurityEvent(env, {
              eventType: "upload_rejected",
              actorHash: identityKey,
              ipHash,
              path: url.pathname,
              statusCode: 413,
              detail: { reason: "stream_overflow" },
            });
            return jsonResponse(
              {
                code: "PAYLOAD_TOO_LARGE",
                message: `Audio chunk exceeds the ${(maxChunkBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
              },
              413,
              origin,
            );
          }
          audioBytes = rawAudio.bytes;
          mimeType = ctype || "audio/wav";
          sourceLang = (url.searchParams.get("source_language") || "auto").toLowerCase();
          targetLang = normalizeTargetLang(url.searchParams.get("target_language") || "en").code;
          offsetSec = Math.max(0, Number(url.searchParams.get("offset_sec") || "0") || 0);
          declaredDurationSec = Math.max(0, Number(url.searchParams.get("duration_sec") || "0") || 0);
        }
      } catch (err) {
        return jsonResponse(
          { code: "INVALID_BODY", message: `Could not parse audio upload: ${err instanceof Error ? err.message : "invalid body"}` },
          400,
          origin,
        );
      }

      filename = sanitizeAudioFilename(filename);

      if (audioBytes.byteLength < 256) {
        return jsonResponse({ code: "EMPTY_AUDIO", message: "Audio chunk is empty or too short." }, 400, origin);
      }
      if (audioBytes.byteLength > maxChunkBytes) {
        await logSecurityEvent(env, {
          eventType: "upload_rejected",
          actorHash: identityKey,
          ipHash,
          path: url.pathname,
          statusCode: 413,
          detail: { reason: "multipart_oversize" },
        });
        return jsonResponse(
          {
            code: "PAYLOAD_TOO_LARGE",
            message: `Audio chunk (${(audioBytes.byteLength / 1048576).toFixed(2)} MB) exceeds ${(maxChunkBytes / 1048576).toFixed(1)} MB limit.`,
          },
          413,
          origin,
        );
      }

      // Inspect real binary container magic bytes (rejects HTML/SVG/EXE/ZIP/PDF/polyglots)
      const sigCheck = validateAudioMagicBytes(audioBytes);
      if (!sigCheck.valid) {
        await logSecurityEvent(env, {
          eventType: "upload_rejected",
          actorHash: identityKey,
          ipHash,
          path: url.pathname,
          statusCode: 415,
          detail: { reason: "invalid_magic_bytes" },
        });
        return jsonResponse(
          {
            code: "INVALID_MEDIA_SIGNATURE",
            message: sigCheck.reason || "Unsupported audio file signature.",
          },
          415,
          origin,
        );
      }
      if (sigCheck.detectedFormat) {
        mimeType = sigCheck.detectedFormat;
      }

      if (declaredDurationSec > maxChunkDuration) {
        return jsonResponse(
          {
            code: "DURATION_TOO_LONG",
            message: `Single chunk duration (${declaredDurationSec}s) exceeds ${maxChunkDuration}s limit. Split audio into <=60s chunks.`,
          },
          400,
          origin,
        );
      }
      const effectivePlan = await getPlanDailyEntitlement(env, authUser ? authUser.plan_id : "guest");
      const planMaxJobDur = Math.max(maxJobDuration, effectivePlan.max_job_duration_sec);

      if (offsetSec + declaredDurationSec > planMaxJobDur) {
        return jsonResponse(
          {
            code: "JOB_DURATION_EXCEEDED",
            message: `Your ${effectivePlan.display_name} plan supports videos up to ${Math.floor(planMaxJobDur / 60)} minutes per job. Longer videos can run locally on desktop.`,
          },
          400,
          origin,
        );
      }

      const normalizedTarget = normalizeTargetLang(targetLang);
      targetLang = normalizedTarget.code;
      const targetLocale = normalizedTarget.locale;
      // Groq /audio/translations ONLY outputs English — NEVER allow direct speech-to-English when target is Bangla or any non-English language.
      if (targetLang !== "en") {
        groqDirectTranslate = false;
      }

      // Cross-isolate D1 + memory idempotency check (versioned v83 & scoped to identityKey so no cross-user cache bleed!)
      const routeKey = `${preferredAsrProvider || "auto"}:${groqModelOverride || "default"}:${preferredMtProvider || "auto"}:${preferredMtModel || "default"}:${allowFallback ? "fb1" : "fb0"}`;
      const idemKey = !userSuppliedByok && effectiveJobId ? `idem:v83:${identityKey}:${effectiveJobId}:${chunkIndex}:${sourceLang}:${targetLang}:${routeKey}` : "";
      if (idemKey) {
        const cached = await getIdempotentChunk(env, idemKey);
        if (cached) {
          return jsonResponse({ ...cached, cached_idempotent: true }, 200, origin);
        }
      }

      const ipCount = await getIpHourlyCount(env, ipHash);
      if (ipCount >= maxIpPerHour) {
        await logSecurityEvent(env, {
          eventType: "rate_limit_triggered",
          actorHash: identityKey,
          ipHash,
          path: url.pathname,
          statusCode: 429,
          detail: { scope: "ip_hourly_audio" },
        });
        return jsonResponse(
          {
            code: "RATE_LIMITED",
            user_status: "retry_later",
            message: "Hourly network burst limit reached. Please wait a few minutes and tap Retry.",
            retry_after_sec: 300,
          },
          429,
          origin,
          { "Retry-After": "300" },
        );
      }

      const qCtx = await buildQuotaCtx();
      const whisperLang = sourceLang === "auto" ? undefined : WHISPER_LANG_CODE[sourceLang];
      const finalJobId = effectiveJobId || `job_${Date.now().toString(36)}`;
      const estChunkDurSec = Math.max(5, Math.min(90, declaredDurationSec || Math.round(audioBytes.byteLength / 32000) || 10));
      const reservationKey = `res:${identityKey}:${finalJobId}:${chunkIndex}`;
      let activeReservation = false;

      // Authoritative Server-Side Daily Quota Reservation (skipped only for personal BYOK keys)
      if (!userSuppliedByok) {
        const resv = await reserveDailyAudioQuota(env, {
          reservationKey,
          identityKey,
          identityType,
          ipHash,
          planId: effectivePlan.plan_id,
          userId: authUser?.user_id || null,
          audioSeconds: estChunkDurSec,
        });
        if (!resv.ok) {
          await logSecurityEvent(env, {
            eventType: resv.code === "CONCURRENT_JOB_LIMIT" || resv.code === "DUPLICATE_IN_FLIGHT" ? "concurrency_rejected" : "quota_exhausted",
            actorHash: identityKey,
            ipHash,
            path: url.pathname,
            statusCode: resv.status,
            detail: { code: resv.code, plan: effectivePlan.plan_id },
          });
          return jsonResponse(
            {
              code: resv.code,
              user_status: resv.code === "CONCURRENT_JOB_LIMIT" || resv.code === "DUPLICATE_IN_FLIGHT" ? "retry_later" : "daily_free_capacity_exhausted",
              message: resv.message,
              resets_at_utc: resv.snapshot.resets_at_utc,
              resets_at_bst_label: resv.snapshot.resets_at_bst_label,
              retry_after_sec: resv.retryAfterSec,
              daily_usage: resv.snapshot,
            },
            resv.status,
            origin,
            { "Retry-After": String(resv.retryAfterSec) },
          );
        }
        activeReservation = !resv.alreadySettled;
      }

      // Step 1: Modular AI Router ASR (supports optional session-only BYOK)
      let routedAsr;
      try {
        routedAsr = await routeAsrRequest(
          env,
          {
            audioBytes,
            filename,
            mimeType,
            sourceLanguage: sourceLang,
            whisperLang,
            declaredDurationSec,
            allowGeminiFreeTierConsent: allowGeminiConsent,
            groqModelOverride,
            groqDirectTranslate,
            preferredAsrProvider,
            allowFallback,
            asrPrompt,
            gapRecovery,
          },
          qCtx,
          byok,
        );
      } catch (err) {
        if (activeReservation) {
          await releaseDailyAudioQuota(env, { reservationKey, identityKey, recordFailure: true });
          activeReservation = false;
        }
        const msg = err instanceof Error ? err.message : String(err);
        const isConsent = /CONSENT_REQUIRED/i.test(msg);
        const isQuota = /QUOTA_EXHAUSTED|429|quota|limit|neuron/i.test(msg);
        const isAuth = /401|403|INVALID_API_KEY|UNAUTHENTICATED/i.test(msg);
        if (!userSuppliedByok && !isConsent) {
          await recordProviderUsage(env, "cloudflare_workers_ai", 0, 0, Date.now() - reqStart, true);
        }
        await recordJobOwner(env, finalJobId, identityKey);
        await upsertJobRecord(env, {
          jobId: finalJobId,
          sessionHash,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          chunkDurationSec: declaredDurationSec,
          status: "failed",
          providerUsed: userSuppliedByok ? "byok" : "none",
          asrModel: "",
          translationModel: null,
          fallbackUsed: false,
          errorCode: isConsent ? "CONSENT_REQUIRED" : isAuth && userSuppliedByok ? "BYOK_AUTH_FAILED" : isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
        });
        return jsonResponse(
          {
            code: isConsent ? "CONSENT_REQUIRED" : isAuth && userSuppliedByok ? "BYOK_AUTH_FAILED" : isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
            user_status: isQuota ? "daily_free_capacity_exhausted" : "temporary_provider_unavailable",
            diagnostic_code: msg.split(":")[0].slice(0, 48),
            message: isConsent
              ? msg.replace(/^[A-Z0-9_]+:\s*/, "")
              : isAuth && userSuppliedByok
                ? "Your personal API key was rejected by the upstream provider (401/403). Check or clear your session key in Settings."
                : isQuota
                  ? msg.replace(/^QUOTA_EXHAUSTED:\s*/i, "") || "Shared free Cloud AI pool is temporarily at capacity. Your daily allowance was NOT charged — resets at 00:00 UTC (06:00 AM BST)."
                  : !allowFallback && preferredAsrProvider && preferredAsrProvider !== "auto"
                    ? `Selected speech provider (${preferredAsrProvider}) could not complete the request (${msg.split(":")[0]}). Your daily allowance was NOT charged.`
                    : "Cloud transcription service is temporarily unavailable. Your daily allowance was NOT charged — tap Retry in a few seconds.",
            resets_at_utc: isQuota ? nextUtcMidnightIso() : undefined,
            resets_at_bst_label: isQuota ? "06:00 AM BST (Bangladesh, UTC+6)" : undefined,
            retry_after_sec: isQuota ? secondsUntilUtcMidnight() : 15,
          },
          isConsent ? 403 : isAuth && userSuppliedByok ? 401 : isQuota ? 429 : 503,
          origin,
          { "Retry-After": String(isQuota ? secondsUntilUtcMidnight() : 15) },
        );
      }

      const asr = routedAsr.asr;
      const cleanSegs = splitLongSegmentsByWords(asr.segments, offsetSec);
      const effectiveSource = sourceLang !== "auto" ? sourceLang : asr.detectedLanguage;
      const needsTranslation =
        !(groqDirectTranslate && asr.provider === "groq_speech_api") &&
        targetLang !== "none" &&
        effectiveSource.slice(0, 2) !== targetLang.slice(0, 2) &&
        cleanSegs.length > 0;

      // Step 2: Modular AI Router Contextual Translation (100% Segment Coverage Enforced — Zero Silent Source Fallback)
      const diagnosticId = `diag_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      let mtProvider: TranscribeChunkResponse["translation_provider"] = null;
      let mtModelUsed: string | null = null;
      let mtRouteReason = "Source and target languages match; passthrough.";
      let mtNeurons = 0;
      let mtFallback = false;
      let mtByokUsed = false;
      let mtPartialError: string | null = null;
      const allFallbackEvents: FallbackEventRecord[] = [...(routedAsr.fallbackEvents || [])];
      let translationCoverage: TranslationCoverage = {
        total: cleanSegs.length,
        translated: cleanSegs.length,
        missing_ids: [],
        complete: true,
      };
      const outputSegments: OutputSegment[] = [];

      if (needsTranslation) {
        const mtInput = cleanSegs.map((s, idx) => ({ id: idx, text: s.text }));
        const routedMt = await routeCompleteTextTranslation(
          env,
          {
            cues: mtInput,
            sourceLanguage: effectiveSource,
            targetLanguage: targetLang,
            glossary: glossaryTerms,
            allowGeminiFreeTierConsent: allowGeminiConsent,
            allowOpenRouterFreeConsent: allowOpenRouterConsent,
            preferredMtProvider,
            preferredMtModel,
            allowFallback,
            previousContext,
          },
          {
            ...qCtx,
            cloudflareNeuronsUsed: qCtx.cloudflareNeuronsUsed + asr.estNeurons,
          },
          byok,
        );

        mtProvider = routedMt.result.provider;
        mtModelUsed = routedMt.result.modelUsed;
        mtRouteReason = routedMt.routeReason;
        mtNeurons = routedMt.result.estNeurons;
        mtFallback = routedMt.result.fallbackUsed;
        mtByokUsed = Boolean(routedMt.result.byokUsed);
        translationCoverage = routedMt.coverage;
        mtPartialError = routedMt.partialError;
        if (routedMt.fallbackEvents?.length) {
          allFallbackEvents.push(...routedMt.fallbackEvents);
        }

        // Strict V8.4 rule: NEVER substitute original source text as translated_text when translation is missing!
        for (let idx = 0; idx < cleanSegs.length; idx++) {
          const seg = cleanSegs[idx];
          const validTr = routedMt.result.translations.get(idx) ?? "";
          outputSegments.push({
            start_sec: seg.start,
            end_sec: seg.end,
            original_text: seg.text,
            translated_text: validTr,
            words: seg.words,
          });
        }
      } else {
        mtProvider = "passthrough";
        for (const seg of cleanSegs) {
          outputSegments.push({
            start_sec: seg.start,
            end_sec: seg.end,
            original_text: seg.text,
            translated_text: seg.text,
            words: seg.words,
          });
        }
      }

      const chunkStatus: "completed" | "partial_translation" = translationCoverage.complete
        ? "completed"
        : "partial_translation";

      const actualDur = Math.max(asr.durationSec, declaredDurationSec, 5);
      const totalLatencyMs = Date.now() - reqStart;

      // Record durable shared usage & job record in D1 (do not debit shared quota when personal BYOK ran)
      if (!asr.byokUsed) {
        await recordProviderUsage(
          env,
          asr.provider,
          actualDur,
          asr.estNeurons + (!mtByokUsed && mtProvider === "cloudflare_workers_ai" ? mtNeurons : 0),
          totalLatencyMs,
          false,
        );
      }
      if (!mtByokUsed && mtProvider && mtProvider !== "passthrough" && mtProvider !== asr.provider) {
        await recordProviderUsage(env, mtProvider, 0, mtNeurons, 0, false);
      }
      // Settle authoritative daily usage ONCE for source audio (ASR + translation combined; never double-charged)
      let settledDailySnap = await getDailyUsageSnapshot(env, {
        identityKey,
        identityType,
        planId: effectivePlan.plan_id,
        userId: authUser?.user_id || null,
      });
      if (!asr.byokUsed && !mtByokUsed) {
        if (activeReservation) {
          settledDailySnap = await settleDailyAudioQuota(env, {
            reservationKey,
            identityKey,
            identityType,
            ipHash,
            userId: authUser?.user_id || null,
            planId: effectivePlan.plan_id,
            actualAudioSeconds: actualDur,
          });
          activeReservation = false;
        }
        await incrementSessionUsage(env, sessionHash, actualDur);
        if (authUser) {
          await recordAccountUsage(env, authUser.user_id, {
            audioSeconds: actualDur,
            chunks: 1,
            translationReqs: needsTranslation ? 1 : 0,
          });
        }
      } else if (activeReservation) {
        await releaseDailyAudioQuota(env, { reservationKey, identityKey, recordFailure: false });
        activeReservation = false;
      }
      await incrementIpHourlyCount(env, ipHash);
      await recordProductEvent(
        env,
        "transcription_completed",
        authUser ? authUser.user_id : sessionHash,
        effectivePlan.plan_id,
        { asr_provider: asr.provider, mt_provider: mtProvider || "passthrough" },
      );

      const anyFallback = routedAsr.fallbackUsed || mtFallback;
      const anyByokUsed = Boolean(asr.byokUsed || mtByokUsed);
      if (anyFallback) {
        await recordProductEvent(
          env,
          "provider_fallback",
          authUser ? authUser.user_id : sessionHash,
          effectivePlan.plan_id,
          { asr_provider: asr.provider, mt_provider: mtProvider || "passthrough", events: allFallbackEvents.length },
        );
      }
      if (chunkStatus === "partial_translation") {
        await recordProductEvent(
          env,
          "translation_partial",
          authUser ? authUser.user_id : sessionHash,
          effectivePlan.plan_id,
          { total: translationCoverage.total, missing: translationCoverage.missing_ids.length, target: targetLang },
        );
      }
      await recordJobOwner(env, finalJobId, identityKey);
      await upsertJobRecord(env, {
        jobId: finalJobId,
        sessionHash,
        sourceLanguage: effectiveSource,
        targetLanguage: targetLang,
        chunkDurationSec: actualDur,
        status: chunkStatus,
        providerUsed: anyByokUsed ? `${asr.provider}:byok` : asr.provider,
        asrModel: asr.model,
        translationModel: mtModelUsed,
        fallbackUsed: anyFallback,
      });

      const asrIsZdr =
        asr.provider === "cloudflare_workers_ai" ||
        asr.provider === "groq_speech_api" ||
        asr.provider === "azure_speech_f0";
      const mtIsZdr =
        !mtProvider ||
        mtProvider === "passthrough" ||
        mtProvider === "cloudflare_workers_ai" ||
        mtProvider === "groq_speech_api";

      logSafeTranslationDiag({
        event: "transcribe_chunk",
        source_language: effectiveSource,
        target_language: targetLang,
        target_locale: targetLocale,
        asr_provider: asr.provider,
        asr_model: asr.model,
        translation_provider: mtProvider,
        translation_model: mtModelUsed,
        status: chunkStatus,
        error_code: mtPartialError ? mtPartialError.slice(0, 48) : null,
        latency_ms: totalLatencyMs,
      });

      const updatedQ = await getDailyQuotaState(env);
      const responseBody: TranscribeChunkResponse = {
        job_id: finalJobId,
        chunk_index: chunkIndex,
        diagnostic_id: diagnosticId,
        status: chunkStatus,
        user_status: anyFallback ? "alternative_provider_active" : "cloud_ai_ready",
        provider: asr.provider,
        translation_provider: mtProvider,
        asr_model: asr.model,
        translation_model: mtModelUsed,
        fallback_used: anyFallback,
        fallback_events: allFallbackEvents,
        byok_used: anyByokUsed,
        route_reason: routedAsr.routeReason,
        translation_route_reason: mtRouteReason,
        translation_coverage: translationCoverage,
        translation_error: mtPartialError,
        detected_language: asr.detectedLanguage,
        target_language: targetLang,
        target_locale: targetLocale,
        duration_sec: Number(actualDur.toFixed(2)),
        latency_ms: totalLatencyMs,
        rate_limit_headers: asr.rateLimitHeaders,
        segments: outputSegments,
        diagnostics: {
          source_language: effectiveSource,
          target_language: targetLang,
          target_locale: targetLocale,
          asr_provider: asr.provider,
          asr_model: asr.model,
          translation_provider: mtProvider,
          translation_model: mtModelUsed,
          status: chunkStatus,
          error_code: mtPartialError ? mtPartialError.slice(0, 48) : null,
        },
        privacy_applied: {
          audio_provider: asr.provider,
          translation_provider: mtProvider,
          video_uploaded: false,
          audio_only: true,
          zero_data_retention: asrIsZdr && mtIsZdr,
          byok_key_stored_on_server: false,
        },
        quota: {
          daily_neurons_used: updatedQ.cloudflareNeuronsUsed,
          daily_neuron_budget: dailyBudget,
          daily_pct_used: Math.min(100, Number(((updatedQ.cloudflareNeuronsUsed / dailyBudget) * 100).toFixed(1))),
          groq_audio_sec_used: updatedQ.groqAudioSecUsed,
          groq_audio_sec_budget: groqDailySecBudget,
          azure_monthly_audio_sec_used: updatedQ.azureMonthlyAudioSecUsed,
          azure_monthly_audio_sec_budget: azureMonthlySecBudget,
          openrouter_daily_reqs_used: updatedQ.openRouterDailyReqs,
          openrouter_daily_req_budget: openRouterDailyReqBudget,
          resets_at_utc: nextUtcMidnightIso(),
          resets_at_bst_label: settledDailySnap.resets_at_bst_label,
          user_daily_limit_minutes: settledDailySnap.daily_audio_limit_minutes,
          user_daily_used_minutes: settledDailySnap.audio_minutes_used,
          user_daily_remaining_minutes: settledDailySnap.remaining_minutes,
          user_plan_id: settledDailySnap.plan_id,
        },
      };

      if (idemKey && chunkStatus === "completed") {
        await saveIdempotentChunk(env, idemKey, responseBody);
      }
      return jsonResponse(responseBody, 200, origin);
    }

    // ----------------------------------------------------------------
    // ----------------------------------------------------------------
    // POST /v1/generate-style — AI Caption Style Generator (Validated Visual Properties ONLY)
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/generate-style") {
      const rl = await consumeRateLimit(env, `rl:style_ip:${ipHash}`, 40, 3600, 0);
      if (!rl.allowed) {
        return jsonResponse({ code: "RATE_LIMITED", message: "Style generator rate limit reached. Try again shortly." }, 429, origin);
      }
      const parsed = await readBoundedJson<{ prompt?: string; target_language?: string }>(request, 4096);
      if (!parsed.ok) return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      const promptText = String(parsed.data.prompt || "").trim().slice(0, 320);
      if (!promptText) {
        return jsonResponse({ code: "EMPTY_PROMPT", message: "Describe the caption style you want to generate." }, 400, origin);
      }
      const res = await generateAiCaptionStyle(env, promptText, String(parsed.data.target_language || "en"));
      return jsonResponse({ ok: true, style: res.style, rationale: res.rationale, provider: res.provider }, 200, origin);
    }

    // ----------------------------------------------------------------
    // POST /v1/translate-segments — Hardened Re-translation (Signed Guest / Auth + Rate Limited)
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/translate-segments") {
      const authUser = await authenticateRequest(env, request);
      const verifiedGuest = authUser ? null : await resolveVerifiedGuestFromRequest(env, request);
      if (!authUser && !verifiedGuest) {
        await logSecurityEvent(env, {
          eventType: "guest_token_invalid",
          ipHash,
          path: url.pathname,
          statusCode: 401,
        });
        return jsonResponse(
          { code: "GUEST_TOKEN_REQUIRED", message: "Signed guest session token or account authentication required." },
          401,
          origin,
        );
      }
      const identityKey = authUser ? `user:${authUser.user_id}` : `guest:${verifiedGuest!.guestHash}`;
      const byok = parseByokHeaders(request.headers);

      if (!hasAnyByok(byok)) {
        const hourlyLimit = authUser ? 80 : 30;
        const [idRl, ipRl] = await Promise.all([
          consumeRateLimit(env, `rl:tr_id:${identityKey}`, hourlyLimit, 3600, 0),
          consumeRateLimit(env, `rl:tr_ip:${ipHash}`, 90, 3600, 0),
        ]);
        if (!idRl.allowed || !ipRl.allowed) {
          const retrySec = !idRl.allowed ? idRl.retryAfterSec : ipRl.retryAfterSec;
          await logSecurityEvent(env, {
            eventType: "rate_limit_triggered",
            actorHash: identityKey,
            ipHash,
            path: url.pathname,
            statusCode: 429,
            detail: { scope: "translate_segments" },
          });
          return jsonResponse(
            {
              code: "RATE_LIMITED",
              user_status: "retry_later",
              message: "Hourly subtitle re-translation rate limit reached. Please wait a few minutes and retry.",
              retry_after_sec: retrySec,
            },
            429,
            origin,
            { "Retry-After": String(retrySec) },
          );
        }
      }

      const qCtx = await buildQuotaCtx();
      const parsed = await readBoundedJson<{
        source_language?: string;
        target_language?: string;
        segments?: Array<{ id: number; text: string }>;
        glossary?: GlossaryEntry[];
        allow_gemini_free_tier_consent?: boolean;
        allow_openrouter_free_consent?: boolean;
        preferred_provider?: "auto" | "groq" | "cloudflare" | "gemini" | "openrouter";
        translation_model?: string;
        allow_fallback?: boolean;
      }>(request, 65_536);
      if (!parsed.ok) {
        return jsonResponse({ code: parsed.code, message: parsed.message }, parsed.status, origin);
      }
      const body = parsed.data;

      const segs = Array.isArray(body.segments)
        ? body.segments
            .slice(0, 120)
            .filter((s) => s && typeof s.id === "number" && typeof s.text === "string" && s.text.trim().length > 0)
            .map((s) => ({ id: s.id, text: s.text.slice(0, 600) }))
        : [];
      if (!segs.length) {
        return jsonResponse({ code: "EMPTY_SEGMENTS", message: "No segments provided." }, 400, origin);
      }

      const mtReqStart = Date.now();
      const srcNorm = (body.source_language || "ar").trim().toLowerCase();
      const normTgt = normalizeTargetLang(body.target_language || "en");

      try {
        const mtDiagnosticId = `diag_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
        const routedMt = await routeCompleteTextTranslation(
          env,
          {
            cues: segs,
            sourceLanguage: srcNorm,
            targetLanguage: normTgt.code,
            glossary: Array.isArray(body.glossary) ? body.glossary : [],
            allowGeminiFreeTierConsent:
              body.allow_gemini_free_tier_consent === true ||
              request.headers.get("X-Bayan-Gemini-Consent") === "true",
            allowOpenRouterFreeConsent:
              body.allow_openrouter_free_consent === true ||
              request.headers.get("X-Bayan-OpenRouter-Consent") === "true",
            preferredMtProvider: body.preferred_provider,
            preferredMtModel: body.translation_model,
            allowFallback: body.allow_fallback !== false,
          },
          qCtx,
          byok,
        );
        if (!routedMt.result.byokUsed && routedMt.result.provider !== "passthrough") {
          await recordProviderUsage(
            env,
            routedMt.result.provider,
            0,
            routedMt.result.estNeurons,
            routedMt.result.latencyMs,
            false,
          );
        }
        const trStatus = routedMt.coverage.complete ? "completed" : "partial_translation";
        logSafeTranslationDiag({
          event: "translate_segments",
          source_language: srcNorm,
          target_language: normTgt.code,
          target_locale: normTgt.locale,
          translation_provider: routedMt.result.provider,
          translation_model: routedMt.result.modelUsed,
          status: trStatus,
          error_code: routedMt.partialError ? routedMt.partialError.slice(0, 48) : null,
          latency_ms: Date.now() - mtReqStart,
        });
        return jsonResponse(
          {
            status: trStatus,
            diagnostic_id: mtDiagnosticId,
            provider: routedMt.result.provider,
            translation_model: routedMt.result.modelUsed,
            source_language: srcNorm,
            target_language: normTgt.code,
            target_locale: normTgt.locale,
            fallback_used: routedMt.result.fallbackUsed,
            fallback_events: routedMt.fallbackEvents,
            byok_used: Boolean(routedMt.result.byokUsed),
            route_reason: routedMt.routeReason,
            translation_coverage: routedMt.coverage,
            missing_ids: routedMt.coverage.missing_ids,
            translation_error: routedMt.partialError,
            diagnostics: {
              source_language: srcNorm,
              target_language: normTgt.code,
              target_locale: normTgt.locale,
              translation_provider: routedMt.result.provider,
              translation_model: routedMt.result.modelUsed,
              status: trStatus,
              error_code: routedMt.partialError ? routedMt.partialError.slice(0, 48) : null,
            },
            // Strict V8.4 rule: NEVER substitute original source text on failed segments
            translations: segs.map((s) => ({
              id: s.id,
              translated_text: routedMt.result.translations.get(s.id) ?? "",
              missing: !routedMt.result.translations.has(s.id),
            })),
          },
          200,
          origin,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isConsent = /CONSENT_REQUIRED/i.test(msg);
        const isPaidBlocked = /OPENROUTER_PAID_MODEL_BLOCKED/i.test(msg);
        const isMismatch = /TARGET_LANGUAGE_MISMATCH/i.test(msg);
        const isQuota = /QUOTA_EXHAUSTED|429/i.test(msg);
        const isAuth = /401|403|INVALID_API_KEY|UNAUTHENTICATED/i.test(msg);
        const errCode = isConsent
          ? "CONSENT_REQUIRED"
          : isPaidBlocked
            ? "PAID_MODEL_BLOCKED"
            : isMismatch
              ? "TARGET_LANGUAGE_UNSUPPORTED"
              : isAuth && hasAnyByok(byok)
                ? "BYOK_AUTH_FAILED"
                : isQuota
                  ? "QUOTA_EXHAUSTED"
                  : "PROVIDER_UNAVAILABLE";
        logSafeTranslationDiag({
          event: "translate_segments",
          source_language: srcNorm,
          target_language: normTgt.code,
          target_locale: normTgt.locale,
          translation_provider: body.preferred_provider || "auto",
          translation_model: body.translation_model || null,
          status: "failed",
          error_code: errCode,
          latency_ms: Date.now() - mtReqStart,
        });
        return jsonResponse(
          {
            code: errCode,
            user_status: isQuota ? "daily_free_capacity_exhausted" : "temporary_provider_unavailable",
            diagnostic_code: msg.split(":")[0].slice(0, 48),
            message: isConsent
              ? msg.replace(/^[A-Z0-9_]+:\s*/, "")
              : isPaidBlocked
                ? "Only verified free models are permitted under Bayan Studio's $0 policy."
                : isMismatch
                  ? `Selected translation provider could not produce valid ${normTgt.code === "bn" ? "Bangla (বাংলা)" : normTgt.code.toUpperCase()} subtitles. Enable Automatic Failover or choose Groq / Gemini.`
                  : isAuth && hasAnyByok(byok)
                    ? "Your personal API key was rejected by the upstream provider (401/403). Check or clear your session key in Settings."
                    : isQuota
                      ? "Daily free translation capacity reached. Resets at 00:00 UTC."
                      : "Translation provider temporarily unavailable. Please retry.",
            resets_at_utc: isQuota ? nextUtcMidnightIso() : undefined,
          },
          isConsent ? 403 : isPaidBlocked ? 400 : isMismatch ? 422 : isAuth && hasAnyByok(byok) ? 401 : isQuota ? 429 : 503,
          origin,
        );
      }
    }

    return jsonResponse({ code: "NOT_FOUND", message: "Unknown endpoint." }, 404, origin);
  },
};
