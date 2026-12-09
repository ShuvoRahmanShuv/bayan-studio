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
import {
  type QuotaBudgetContext,
  computeOverallUserStatus,
  getAllProviderHealth,
  routeAsrRequest,
  routeTextTranslation,
} from "./providers/router";
import {
  type Env,
  type GlossaryEntry,
  type OutputSegment,
  type TranscribeChunkResponse,
  WHISPER_LANG_CODE,
  nextUtcMidnightIso,
  secondsUntilUtcMidnight,
  sha256Short,
  splitLongSegmentsByWords,
} from "./providers/types";

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true; // Native Android / desktop HTTP clients without Origin header
  const o = origin.toLowerCase();
  if (o === "https://bayan-studio.pages.dev") return true;
  if (/^https:\/\/[a-z0-9-]+\.bayan-studio\.pages\.dev$/.test(o)) return true;
  if (o === "https://localhost" || o === "capacitor://localhost" || o === "ionic://localhost") return true;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) return true;
  return false;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && isOriginAllowed(origin) ? origin : "https://bayan-studio.pages.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-Bayan-Session, X-Bayan-Job-Id, X-Bayan-Chunk-Index, X-Bayan-Gemini-Consent, CF-Turnstile-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "X-Bayan-Retention": "zero-data-retention",
    "X-Bayan-Api-Version": "6.0.0",
  };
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

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (!isOriginAllowed(origin)) {
      return jsonResponse({ code: "FORBIDDEN_ORIGIN", message: "Origin not permitted." }, 403, origin);
    }

    const apiVersion = env.API_VERSION || "6.0.0";
    const dailyBudget = Number(env.DAILY_NEURON_BUDGET || "9200");
    const groqDailySecBudget = Number(env.GROQ_DAILY_AUDIO_SEC_BUDGET || "26000");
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
      };
    };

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
          resets_at_utc: nextUtcMidnightIso(),
        },
        privacy: {
          video_uploaded: false,
          audio_only: true,
          retention:
            "Zero Data Retention on Cloudflare Workers AI; audio is discarded immediately after inference and never used for model training. Google Gemini Free is strictly disabled unless explicitly opted in for text-only translation.",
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
      return jsonResponse(
        {
          version: apiVersion,
          routing_strategy: "groq_primary_when_configured -> cloudflare_workers_ai_zdr -> optional_consented_gemini_text_only",
          zero_cost_policy: "No automatic paid fallbacks. Hard-stopped on free quotas until 00:00 UTC.",
          providers: getAllProviderHealth(env, qCtx),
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
    // GET /v1/jobs/:jobId — Query job record in D1
    // ----------------------------------------------------------------
    if (request.method === "GET" && url.pathname.startsWith("/v1/jobs/")) {
      const jobId = url.pathname.slice("/v1/jobs/".length).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      if (!jobId) return jsonResponse({ code: "INVALID_JOB_ID", message: "Missing job ID." }, 400, origin);
      const record = await getJobRecord(env, jobId);
      if (!record) return jsonResponse({ code: "JOB_NOT_FOUND", message: "Job record not found." }, 404, origin);
      return jsonResponse(record, 200, origin);
    }

    // ----------------------------------------------------------------
    // Optional lightweight D1 subtitle-project metadata sync (NEVER videos)
    // ----------------------------------------------------------------
    if (url.pathname === "/v1/projects" || url.pathname.startsWith("/v1/projects/")) {
      const rawSession = (request.headers.get("X-Bayan-Session") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
      if (rawSession.length < 6) {
        return jsonResponse({ code: "SESSION_REQUIRED", message: "Valid X-Bayan-Session header required." }, 400, origin);
      }
      const sessionHash = await sha256Short(`sess:${rawSession}`);

      if (request.method === "GET" && url.pathname === "/v1/projects") {
        const projects = await listSavedProjects(env, sessionHash);
        return jsonResponse({ projects }, 200, origin);
      }

      if (request.method === "PUT" && url.pathname.startsWith("/v1/projects/")) {
        const projectId = url.pathname.slice("/v1/projects/".length).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
        if (!projectId) return jsonResponse({ code: "INVALID_PROJECT_ID", message: "Missing project ID." }, 400, origin);
        let body: {
          title?: string;
          source_language?: string;
          target_language?: string;
          duration_sec?: number;
          caption_count?: number;
          style?: unknown;
          segments?: unknown;
        };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return jsonResponse({ code: "INVALID_JSON", message: "Invalid JSON body." }, 400, origin);
        }
        const saved = await saveProjectMetadata(env, sessionHash, {
          projectId,
          title: String(body.title || "Untitled Project"),
          sourceLanguage: String(body.source_language || "ar"),
          targetLanguage: String(body.target_language || "en"),
          durationSec: Number(body.duration_sec || 0),
          captionCount: Number(body.caption_count || (Array.isArray(body.segments) ? body.segments.length : 0)),
          styleJson: JSON.stringify(body.style || {}),
          segmentsJson: JSON.stringify(Array.isArray(body.segments) ? body.segments : []),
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
    // Session-scoped preferences in D1
    // ----------------------------------------------------------------
    if (url.pathname === "/v1/preferences") {
      const rawSession = (request.headers.get("X-Bayan-Session") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
      if (rawSession.length < 6) {
        return jsonResponse({ code: "SESSION_REQUIRED", message: "Valid X-Bayan-Session header required." }, 400, origin);
      }
      const sessionHash = await sha256Short(`sess:${rawSession}`);
      if (request.method === "GET") {
        const prefs = await getUserPreferences(env, sessionHash);
        return jsonResponse({ preferences: prefs }, 200, origin);
      }
      if (request.method === "PUT") {
        const body = (await request.json().catch(() => ({}))) as {
          preferred_target_lang?: string;
          preferred_caption_mode?: string;
          theme?: string;
        };
        await saveUserPreferences(env, sessionHash, {
          targetLang: String(body.preferred_target_lang || "en"),
          captionMode: String(body.preferred_caption_mode || "translated"),
          theme: String(body.theme || "dark"),
        });
        return jsonResponse({ status: "saved" }, 200, origin);
      }
    }

    // ----------------------------------------------------------------
    // POST /v1/transcribe-chunk — Modular Routed ASR + Translation + D1 Job/Cache
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/transcribe-chunk") {
      const reqStart = Date.now();
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const sessionId = (request.headers.get("X-Bayan-Session") || "anon").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
      const sessionHash = await sha256Short(`sess:${sessionId}`);
      const ipHash = await sha256Short(`ip:${clientIp}`);
      const jobId = (request.headers.get("X-Bayan-Job-Id") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const turnstileToken = request.headers.get("CF-Turnstile-Token");
      const geminiConsentHeader = request.headers.get("X-Bayan-Gemini-Consent") === "true";

      if (!(await verifyTurnstileIfConfigured(env, turnstileToken, clientIp))) {
        return jsonResponse(
          { code: "CHALLENGE_REQUIRED", user_status: "retry_later", message: "Anti-abuse verification failed. Please retry." },
          403,
          origin,
        );
      }

      const declaredLen = Number(request.headers.get("Content-Length") || "0");
      if (declaredLen > maxChunkBytes + 65_536) {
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
          targetLang = String(form.get("target_language") || "en").trim().toLowerCase();
          offsetSec = Math.max(0, Number(form.get("offset_sec") || "0") || 0);
          declaredDurationSec = Math.max(0, Number(form.get("duration_sec") || "0") || 0);
          if (form.get("chunk_index") !== null) chunkIndex = Math.max(0, Number(form.get("chunk_index")) || 0);
          if (!effectiveJobId && form.get("job_id")) {
            effectiveJobId = String(form.get("job_id")).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
          }
          if (String(form.get("allow_gemini_free_tier_consent") || "").toLowerCase() === "true") {
            allowGeminiConsent = true;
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
          audioBytes = new Uint8Array(await request.arrayBuffer());
          mimeType = ctype || "audio/wav";
          sourceLang = (url.searchParams.get("source_language") || "auto").toLowerCase();
          targetLang = (url.searchParams.get("target_language") || "en").toLowerCase();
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

      if (audioBytes.byteLength < 256) {
        return jsonResponse({ code: "EMPTY_AUDIO", message: "Audio chunk is empty or too short." }, 400, origin);
      }
      if (audioBytes.byteLength > maxChunkBytes) {
        return jsonResponse(
          {
            code: "PAYLOAD_TOO_LARGE",
            message: `Audio chunk (${(audioBytes.byteLength / 1048576).toFixed(2)} MB) exceeds ${(maxChunkBytes / 1048576).toFixed(1)} MB limit.`,
          },
          413,
          origin,
        );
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
      if (offsetSec + declaredDurationSec > maxJobDuration) {
        return jsonResponse(
          {
            code: "JOB_DURATION_EXCEEDED",
            message: `Free Cloud AI supports videos up to ${Math.floor(maxJobDuration / 60)} minutes per job to protect shared daily capacity. Longer videos can run locally on desktop.`,
          },
          400,
          origin,
        );
      }

      // Cross-isolate D1 + memory idempotency check (zero extra AI quota on network retries)
      const idemKey = effectiveJobId ? `idem:${effectiveJobId}:${chunkIndex}:${sourceLang}:${targetLang}` : "";
      if (idemKey) {
        const cached = await getIdempotentChunk(env, idemKey);
        if (cached) {
          return jsonResponse({ ...cached, cached_idempotent: true }, 200, origin);
        }
      }

      // Enforce per-session daily fairness + NAT-safe hourly burst protection
      const sessCount = await getSessionChunkCount(env, sessionHash);
      if (sessCount >= maxSessionPerDay) {
        return jsonResponse(
          {
            code: "SESSION_QUOTA_EXHAUSTED",
            user_status: "daily_free_capacity_exhausted",
            message: `Daily free session limit (${maxSessionPerDay} audio chunks) reached to keep Bayan Studio free for everyone. Resets at 00:00 UTC.`,
            resets_at_utc: nextUtcMidnightIso(),
            retry_after_sec: secondsUntilUtcMidnight(),
          },
          429,
          origin,
          { "Retry-After": String(secondsUntilUtcMidnight()) },
        );
      }

      const ipCount = await getIpHourlyCount(env, ipHash);
      if (ipCount >= maxIpPerHour) {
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

      // Step 1: Modular AI Router ASR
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
          },
          qCtx,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isQuota = /QUOTA_EXHAUSTED|429|quota|limit|neuron/i.test(msg);
        await recordProviderUsage(env, "cloudflare_workers_ai", 0, 0, Date.now() - reqStart, true);
        await upsertJobRecord(env, {
          jobId: finalJobId,
          sessionHash,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          chunkDurationSec: declaredDurationSec,
          status: "failed",
          providerUsed: "none",
          asrModel: "",
          translationModel: null,
          fallbackUsed: false,
          errorCode: isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
        });
        return jsonResponse(
          {
            code: isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
            user_status: isQuota ? "daily_free_capacity_exhausted" : "temporary_provider_unavailable",
            message: isQuota
              ? "Daily free Cloud AI capacity is temporarily exhausted. No charges apply — resets at 00:00 UTC (Desktop Local Mode remains available)."
              : "Cloud transcription service is temporarily unavailable. Tap Retry in a few seconds.",
            resets_at_utc: isQuota ? nextUtcMidnightIso() : undefined,
            retry_after_sec: isQuota ? secondsUntilUtcMidnight() : 15,
          },
          isQuota ? 429 : 503,
          origin,
          { "Retry-After": String(isQuota ? secondsUntilUtcMidnight() : 15) },
        );
      }

      const asr = routedAsr.asr;
      const cleanSegs = splitLongSegmentsByWords(asr.segments, offsetSec);
      const effectiveSource = sourceLang !== "auto" ? sourceLang : asr.detectedLanguage;
      const needsTranslation =
        targetLang !== "none" &&
        effectiveSource.slice(0, 2) !== targetLang.slice(0, 2) &&
        cleanSegs.length > 0;

      // Step 2: Modular AI Router Contextual Translation (1:1 Timestamp-Locked)
      let mtProvider: TranscribeChunkResponse["translation_provider"] = null;
      let mtModelUsed: string | null = null;
      let mtNeurons = 0;
      let mtFallback = false;
      const outputSegments: OutputSegment[] = [];

      if (needsTranslation) {
        const mtInput = cleanSegs.map((s, idx) => ({ id: idx, text: s.text }));
        const routedMt = await routeTextTranslation(
          env,
          {
            cues: mtInput,
            sourceLanguage: effectiveSource,
            targetLanguage: targetLang,
            glossary: glossaryTerms,
            allowGeminiFreeTierConsent: allowGeminiConsent,
          },
          {
            ...qCtx,
            cloudflareNeuronsUsed: qCtx.cloudflareNeuronsUsed + asr.estNeurons,
          },
        );
        mtProvider = routedMt.result.provider;
        mtModelUsed = routedMt.result.modelUsed;
        mtNeurons = routedMt.result.estNeurons;
        mtFallback = routedMt.result.fallbackUsed;

        for (let idx = 0; idx < cleanSegs.length; idx++) {
          const seg = cleanSegs[idx];
          outputSegments.push({
            start_sec: seg.start,
            end_sec: seg.end,
            original_text: seg.text,
            translated_text: routedMt.result.translations.get(idx) || seg.text,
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

      const actualDur = Math.max(asr.durationSec, declaredDurationSec, 5);
      const totalLatencyMs = Date.now() - reqStart;

      // Record durable usage & job record in D1
      await recordProviderUsage(
        env,
        asr.provider,
        actualDur,
        asr.estNeurons + (mtProvider === "cloudflare_workers_ai" ? mtNeurons : 0),
        totalLatencyMs,
        false,
      );
      if (mtProvider && mtProvider !== "passthrough" && mtProvider !== asr.provider) {
        await recordProviderUsage(env, mtProvider, 0, mtNeurons, 0, false);
      }
      await incrementSessionUsage(env, sessionHash, actualDur);
      await incrementIpHourlyCount(env, ipHash);

      const anyFallback = routedAsr.fallbackUsed || mtFallback;
      await upsertJobRecord(env, {
        jobId: finalJobId,
        sessionHash,
        sourceLanguage: effectiveSource,
        targetLanguage: targetLang,
        chunkDurationSec: actualDur,
        status: "completed",
        providerUsed: asr.provider,
        asrModel: asr.model,
        translationModel: mtModelUsed,
        fallbackUsed: anyFallback,
      });

      const updatedQ = await getDailyQuotaState(env);
      const responseBody: TranscribeChunkResponse = {
        job_id: finalJobId,
        chunk_index: chunkIndex,
        status: "completed",
        user_status: anyFallback ? "alternative_provider_active" : "cloud_ai_ready",
        provider: asr.provider,
        translation_provider: mtProvider,
        asr_model: asr.model,
        translation_model: mtModelUsed,
        fallback_used: anyFallback,
        route_reason: routedAsr.routeReason,
        detected_language: asr.detectedLanguage,
        duration_sec: Number(actualDur.toFixed(2)),
        latency_ms: totalLatencyMs,
        segments: outputSegments,
        privacy_applied: {
          audio_provider: asr.provider,
          video_uploaded: false,
          audio_only: true,
          zero_data_retention: asr.provider === "cloudflare_workers_ai" || asr.provider === "groq_speech_api",
        },
        quota: {
          daily_neurons_used: updatedQ.cloudflareNeuronsUsed,
          daily_neuron_budget: dailyBudget,
          daily_pct_used: Math.min(100, Number(((updatedQ.cloudflareNeuronsUsed / dailyBudget) * 100).toFixed(1))),
          groq_audio_sec_used: updatedQ.groqAudioSecUsed,
          groq_audio_sec_budget: groqDailySecBudget,
          resets_at_utc: nextUtcMidnightIso(),
        },
      };

      if (idemKey) {
        await saveIdempotentChunk(env, idemKey, responseBody);
      }
      return jsonResponse(responseBody, 200, origin);
    }

    // ----------------------------------------------------------------
    // POST /v1/translate-segments — Re-translate edited text without audio re-upload
    // ----------------------------------------------------------------
    if (request.method === "POST" && url.pathname === "/v1/translate-segments") {
      const qCtx = await buildQuotaCtx();
      let body: {
        source_language?: string;
        target_language?: string;
        segments?: Array<{ id: number; text: string }>;
        glossary?: GlossaryEntry[];
        allow_gemini_free_tier_consent?: boolean;
      };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return jsonResponse({ code: "INVALID_JSON", message: "Invalid JSON body." }, 400, origin);
      }

      const segs = Array.isArray(body.segments) ? body.segments.slice(0, 120) : [];
      if (!segs.length) {
        return jsonResponse({ code: "EMPTY_SEGMENTS", message: "No segments provided." }, 400, origin);
      }

      try {
        const routedMt = await routeTextTranslation(
          env,
          {
            cues: segs,
            sourceLanguage: (body.source_language || "ar").toLowerCase(),
            targetLanguage: (body.target_language || "en").toLowerCase(),
            glossary: Array.isArray(body.glossary) ? body.glossary : [],
            allowGeminiFreeTierConsent:
              body.allow_gemini_free_tier_consent === true ||
              request.headers.get("X-Bayan-Gemini-Consent") === "true",
          },
          qCtx,
        );
        if (routedMt.result.provider !== "passthrough") {
          await recordProviderUsage(
            env,
            routedMt.result.provider,
            0,
            routedMt.result.estNeurons,
            routedMt.result.latencyMs,
            false,
          );
        }
        return jsonResponse(
          {
            status: "completed",
            provider: routedMt.result.provider,
            translation_model: routedMt.result.modelUsed,
            route_reason: routedMt.routeReason,
            translations: segs.map((s) => ({
              id: s.id,
              translated_text: routedMt.result.translations.get(s.id) || s.text,
            })),
          },
          200,
          origin,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isQuota = /QUOTA_EXHAUSTED|429/i.test(msg);
        return jsonResponse(
          {
            code: isQuota ? "QUOTA_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
            user_status: isQuota ? "daily_free_capacity_exhausted" : "temporary_provider_unavailable",
            message: isQuota
              ? "Daily free translation capacity reached. Resets at 00:00 UTC."
              : "Translation provider temporarily unavailable. Please retry.",
            resets_at_utc: isQuota ? nextUtcMidnightIso() : undefined,
          },
          isQuota ? 429 : 503,
          origin,
        );
      }
    }

    return jsonResponse({ code: "NOT_FOUND", message: "Unknown endpoint." }, 404, origin);
  },
};
