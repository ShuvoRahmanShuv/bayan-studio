/**
 * Bayan Studio v6 — Cloudflare D1 Free-Tier Persistence & Quota Accounting Layer
 *
 * Uses Cloudflare D1 Free (5 GB storage, 5M reads/day, 100k writes/day, 0 auto-pause)
 * as the durable backend store for:
 * - Multi-provider daily usage & free-quota accounting (`daily_usage`)
 * - Per-session fairness (`session_usage`)
 * - Cross-isolate idempotent chunk cache (`chunk_cache`, text JSON only, 15 min TTL)
 * - Public job progress records (`jobs`)
 * - Optional lightweight subtitle-only project metadata sync (`saved_projects`, max 256 KB JSON)
 * - Session preferences (`user_preferences`)
 *
 * Falls back gracefully to KV + isolate memory if `env.DB` is temporarily unavailable.
 * Video and audio binary files are NEVER stored in D1.
 */

import {
  type Env,
  type ProviderId,
  type TranscribeChunkResponse,
  currentUtcHourKey,
  secondsUntilUtcMidnight,
  todayUtcKey,
} from "./providers/types";

// Isolate memory fallback mirrors (never exceeds a few KB)
const memDailyNeurons = new Map<string, number>();
const memGroqAudioSec = new Map<string, number>();
const memAzureMonthlyAudioSec = new Map<string, number>();
const memOpenRouterDailyReqs = new Map<string, number>();
const memSessionChunks = new Map<string, number>();
const memIpHourlyChunks = new Map<string, number>();
const memIdempotency = new Map<string, { expiresAt: number; payload: TranscribeChunkResponse }>();

export interface DailyQuotaState {
  cloudflareNeuronsUsed: number;
  groqAudioSecUsed: number;
  azureMonthlyAudioSecUsed: number;
  openRouterDailyReqs: number;
  totalRequestsToday: number;
  totalAudioSecToday: number;
}

export async function getDailyQuotaState(env: Env): Promise<DailyQuotaState> {
  const utcDate = todayUtcKey();
  const utcMonth = utcDate.slice(0, 7); // YYYY-MM
  let d1CfNeurons = 0;
  let d1GroqSec = 0;
  let d1AzureMonthlySec = 0;
  let d1OpenRouterReqs = 0;
  let totalReqs = 0;
  let totalAudio = 0;

  if (env.DB) {
    try {
      const [dailyRes, azureMonthRow] = await Promise.all([
        env.DB.prepare(
          `SELECT provider, request_count, audio_seconds, neurons_estimated
           FROM daily_usage WHERE utc_date = ?`,
        )
          .bind(utcDate)
          .all<{
            provider: string;
            request_count: number;
            audio_seconds: number;
            neurons_estimated: number;
          }>(),
        env.DB.prepare(
          `SELECT COALESCE(SUM(audio_seconds), 0) AS monthly_sec
           FROM daily_usage WHERE provider = 'azure_speech_f0' AND utc_date LIKE ?`,
        )
          .bind(`${utcMonth}%`)
          .first<{ monthly_sec: number }>(),
      ]);

      for (const row of dailyRes.results || []) {
        totalReqs += Number(row.request_count || 0);
        totalAudio += Number(row.audio_seconds || 0);
        if (row.provider === "cloudflare_workers_ai") {
          d1CfNeurons = Number(row.neurons_estimated || 0);
        } else if (row.provider === "groq_speech_api") {
          d1GroqSec = Number(row.audio_seconds || 0);
        } else if (row.provider === "openrouter_free_text") {
          d1OpenRouterReqs = Number(row.request_count || 0);
        }
      }
      d1AzureMonthlySec = Number(azureMonthRow?.monthly_sec || 0);
    } catch {
      /* fallback to KV/memory below */
    }
  }

  // Add legacy v5.2 KV daily neuron counter for seamless same-day v5.2 -> v6 continuity
  // (v6 writes exclusively to D1, so KV stays at 0 on all subsequent UTC days)
  let kvLegacy = 0;
  if (env.QUOTA_KV) {
    try {
      const kvRaw = await env.QUOTA_KV.get(`neurons:${utcDate}`);
      if (kvRaw) kvLegacy = Number(kvRaw) || 0;
    } catch {
      /* ignore */
    }
  }
  const cfNeurons = Math.max(memDailyNeurons.get(utcDate) ?? 0, d1CfNeurons + kvLegacy);
  const groqSec = Math.max(memGroqAudioSec.get(utcDate) ?? 0, d1GroqSec);
  const azureMonthlySec = Math.max(memAzureMonthlyAudioSec.get(utcMonth) ?? 0, d1AzureMonthlySec);
  const openRouterReqs = Math.max(memOpenRouterDailyReqs.get(utcDate) ?? 0, d1OpenRouterReqs);

  memDailyNeurons.set(utcDate, cfNeurons);
  memGroqAudioSec.set(utcDate, groqSec);
  memAzureMonthlyAudioSec.set(utcMonth, azureMonthlySec);
  memOpenRouterDailyReqs.set(utcDate, openRouterReqs);

  return {
    cloudflareNeuronsUsed: Math.round(cfNeurons * 100) / 100,
    groqAudioSecUsed: Math.round(groqSec * 100) / 100,
    azureMonthlyAudioSecUsed: Math.round(azureMonthlySec * 100) / 100,
    openRouterDailyReqs: openRouterReqs,
    totalRequestsToday: totalReqs,
    totalAudioSecToday: Math.round(totalAudio * 100) / 100,
  };
}

export async function recordProviderUsage(
  env: Env,
  provider: ProviderId,
  audioSeconds: number,
  neuronsEstimated: number,
  latencyMs: number,
  isError: boolean,
): Promise<void> {
  const utcDate = todayUtcKey();
  const utcMonth = utcDate.slice(0, 7);
  const nowIso = new Date().toISOString();

  if (provider === "cloudflare_workers_ai" && neuronsEstimated > 0) {
    const next = Math.round(((memDailyNeurons.get(utcDate) ?? 0) + neuronsEstimated) * 100) / 100;
    memDailyNeurons.set(utcDate, next);
  }
  if (provider === "groq_speech_api" && audioSeconds > 0) {
    const next = Math.round(((memGroqAudioSec.get(utcDate) ?? 0) + audioSeconds) * 100) / 100;
    memGroqAudioSec.set(utcDate, next);
  }
  if (provider === "azure_speech_f0" && audioSeconds > 0) {
    const next = Math.round(((memAzureMonthlyAudioSec.get(utcMonth) ?? 0) + audioSeconds) * 100) / 100;
    memAzureMonthlyAudioSec.set(utcMonth, next);
  }
  if (provider === "openrouter_free_text") {
    // OpenRouter counts both successful and failed requests toward its 50 req/day free cap
    memOpenRouterDailyReqs.set(utcDate, (memOpenRouterDailyReqs.get(utcDate) ?? 0) + 1);
  }

  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO daily_usage (utc_date, provider, request_count, audio_seconds, neurons_estimated, error_count, total_latency_ms, updated_at)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?)
         ON CONFLICT(utc_date, provider) DO UPDATE SET
           request_count = request_count + 1,
           audio_seconds = ROUND(audio_seconds + excluded.audio_seconds, 2),
           neurons_estimated = ROUND(neurons_estimated + excluded.neurons_estimated, 2),
           error_count = error_count + excluded.error_count,
           total_latency_ms = total_latency_ms + excluded.total_latency_ms,
           updated_at = excluded.updated_at`,
      )
        .bind(
          utcDate,
          provider,
          Math.max(0, audioSeconds),
          Math.max(0, neuronsEstimated),
          isError ? 1 : 0,
          Math.max(0, Math.round(latencyMs)),
          nowIso,
        )
        .run();
    } catch {
      /* keep memory fallback intact */
    }
  }
}

export async function getSessionChunkCount(env: Env, sessionHash: string): Promise<number> {
  const utcDate = todayUtcKey();
  const key = `${utcDate}:${sessionHash}`;
  let count = memSessionChunks.get(key) ?? 0;
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT chunk_count FROM session_usage WHERE utc_date = ? AND session_hash = ?`,
      )
        .bind(utcDate, sessionHash)
        .first<{ chunk_count: number }>();
      if (row) count = Math.max(count, Number(row.chunk_count || 0));
    } catch {
      /* ignore */
    }
  }
  return count;
}

export async function incrementSessionUsage(
  env: Env,
  sessionHash: string,
  audioSeconds: number,
): Promise<void> {
  const utcDate = todayUtcKey();
  const key = `${utcDate}:${sessionHash}`;
  memSessionChunks.set(key, (memSessionChunks.get(key) ?? 0) + 1);
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO session_usage (utc_date, session_hash, chunk_count, audio_seconds, updated_at)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(utc_date, session_hash) DO UPDATE SET
           chunk_count = chunk_count + 1,
           audio_seconds = ROUND(audio_seconds + excluded.audio_seconds, 2),
           updated_at = excluded.updated_at`,
      )
        .bind(utcDate, sessionHash, Math.max(0, audioSeconds), new Date().toISOString())
        .run();
    } catch {
      /* ignore */
    }
  }
}

export async function getIpHourlyCount(env: Env, ipHash: string): Promise<number> {
  const ipKey = `ip:${currentUtcHourKey()}:${ipHash}`;
  let count = memIpHourlyChunks.get(ipKey) ?? 0;
  if (env.QUOTA_KV) {
    try {
      const raw = await env.QUOTA_KV.get(ipKey);
      if (raw) count = Math.max(count, Number(raw) || 0);
    } catch {
      /* ignore */
    }
  }
  return count;
}

export async function incrementIpHourlyCount(env: Env, ipHash: string): Promise<void> {
  const ipKey = `ip:${currentUtcHourKey()}:${ipHash}`;
  const next = (memIpHourlyChunks.get(ipKey) ?? 0) + 1;
  memIpHourlyChunks.set(ipKey, next);
  // Conserve free KV writes (1k/day) by writing every chunk to memory & KV only on bursts (>= 3 chunks/hr)
  if (env.QUOTA_KV && next >= 3) {
    try {
      await env.QUOTA_KV.put(ipKey, String(next), { expirationTtl: 3600 });
    } catch {
      /* ignore */
    }
  }
}

export async function getIdempotentChunk(
  env: Env,
  idemKey: string,
): Promise<TranscribeChunkResponse | null> {
  if (!idemKey) return null;
  const now = Date.now();
  const memHit = memIdempotency.get(idemKey);
  if (memHit && memHit.expiresAt > now) {
    return memHit.payload;
  }
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT payload_json, expires_at FROM chunk_cache WHERE idem_key = ?`,
      )
        .bind(idemKey)
        .first<{ payload_json: string; expires_at: number }>();
      if (row && Number(row.expires_at) > now && row.payload_json) {
        const parsed = JSON.parse(row.payload_json) as TranscribeChunkResponse;
        memIdempotency.set(idemKey, { expiresAt: Number(row.expires_at), payload: parsed });
        return parsed;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

export async function saveIdempotentChunk(
  env: Env,
  idemKey: string,
  payload: TranscribeChunkResponse,
): Promise<void> {
  if (!idemKey) return;
  const expiresAt = Date.now() + 15 * 60_000;
  memIdempotency.set(idemKey, { expiresAt, payload });

  if (env.DB) {
    try {
      const serialized = JSON.stringify(payload);
      // Cap single cached text payload to 128 KB so D1 stays lean
      if (serialized.length <= 131_072) {
        await env.DB.prepare(
          `INSERT OR REPLACE INTO chunk_cache
             (idem_key, job_id, chunk_index, provider, asr_model, translation_model, detected_language, duration_sec, payload_json, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            idemKey,
            payload.job_id,
            payload.chunk_index,
            payload.provider,
            payload.asr_model,
            payload.translation_model,
            payload.detected_language,
            payload.duration_sec,
            serialized,
            expiresAt,
            new Date().toISOString(),
          )
          .run();
      }
      // Lazily sweep expired text cache rows
      await env.DB.prepare(`DELETE FROM chunk_cache WHERE expires_at < ?`).bind(Date.now()).run();
    } catch {
      /* ignore */
    }
  }
}

export async function upsertJobRecord(
  env: Env,
  job: {
    jobId: string;
    sessionHash: string;
    sourceLanguage: string;
    targetLanguage: string;
    chunkDurationSec: number;
    status: "processing" | "completed" | "partial_translation" | "failed";
    providerUsed: string;
    asrModel: string;
    translationModel: string | null;
    fallbackUsed: boolean;
    errorCode?: string | null;
  },
): Promise<void> {
  if (!env.DB) return;
  const nowIso = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO jobs (job_id, session_hash, source_language, target_language, duration_sec, chunks_completed, status, provider_used, asr_model, translation_model, fallback_used, error_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(job_id) DO UPDATE SET
         duration_sec = ROUND(duration_sec + excluded.duration_sec, 2),
         chunks_completed = chunks_completed + 1,
         status = excluded.status,
         provider_used = excluded.provider_used,
         asr_model = excluded.asr_model,
         translation_model = COALESCE(excluded.translation_model, translation_model),
         fallback_used = MAX(fallback_used, excluded.fallback_used),
         error_code = excluded.error_code,
         updated_at = excluded.updated_at`,
    )
      .bind(
        job.jobId,
        job.sessionHash,
        job.sourceLanguage,
        job.targetLanguage,
        Math.max(0, job.chunkDurationSec),
        job.status,
        job.providerUsed,
        job.asrModel,
        job.translationModel,
        job.fallbackUsed ? 1 : 0,
        job.errorCode || null,
        nowIso,
        nowIso,
      )
      .run();
  } catch {
    /* non-fatal */
  }
}

export async function getJobRecord(env: Env, jobId: string): Promise<Record<string, unknown> | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT job_id, source_language, target_language, duration_sec, chunks_completed,
              status, provider_used, asr_model, translation_model, fallback_used, error_code,
              created_at, updated_at
       FROM jobs WHERE job_id = ?`,
    )
      .bind(jobId)
      .first<Record<string, unknown>>();
    return row || null;
  } catch {
    return null;
  }
}

export async function getPublicStats(env: Env): Promise<Record<string, unknown>> {
  const utcDate = todayUtcKey();
  const base = {
    utc_date: utcDate,
    d1_connected: Boolean(env.DB),
    r2_enabled: false,
    r2_reason: "Disabled under strict $0 policy (R2 requires payment method on file; videos stay 100% on user devices).",
    providers_today: [] as Array<Record<string, unknown>>,
    total_jobs_recorded: 0,
    total_saved_projects: 0,
    resets_at_utc: new Date(Date.now() + secondsUntilUtcMidnight() * 1000).toISOString(),
  };
  if (!env.DB) return base;
  try {
    const [usageRes, jobCountRes, projCountRes] = await Promise.all([
      env.DB.prepare(
        `SELECT provider, request_count, audio_seconds, neurons_estimated, error_count, total_latency_ms
         FROM daily_usage WHERE utc_date = ?`,
      )
        .bind(utcDate)
        .all<{
          provider: string;
          request_count: number;
          audio_seconds: number;
          neurons_estimated: number;
          error_count: number;
          total_latency_ms: number;
        }>(),
      env.DB.prepare(`SELECT COUNT(*) AS cnt FROM jobs`).first<{ cnt: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS cnt FROM saved_projects`).first<{ cnt: number }>(),
    ]);
    base.providers_today = (usageRes.results || []).map((r) => ({
      provider: r.provider,
      requests: Number(r.request_count || 0),
      audio_minutes: Number(((Number(r.audio_seconds || 0)) / 60).toFixed(2)),
      neurons_estimated: Number(r.neurons_estimated || 0),
      errors: Number(r.error_count || 0),
      avg_latency_ms: r.request_count > 0 ? Math.round(Number(r.total_latency_ms || 0) / Number(r.request_count)) : 0,
    }));
    base.total_jobs_recorded = Number(jobCountRes?.cnt || 0);
    base.total_saved_projects = Number(projCountRes?.cnt || 0);
  } catch {
    /* ignore */
  }
  return base;
}

export interface SavedProjectRow {
  project_id: string;
  title: string;
  source_language: string;
  target_language: string;
  duration_sec: number;
  caption_count: number;
  style_json: string;
  segments_json: string;
  updated_at: string;
}

export async function listSavedProjects(env: Env, sessionHash: string): Promise<SavedProjectRow[]> {
  if (!env.DB) return [];
  try {
    const { results } = await env.DB.prepare(
      `SELECT project_id, title, source_language, target_language, duration_sec, caption_count, style_json, segments_json, updated_at
       FROM saved_projects WHERE session_hash = ? ORDER BY updated_at DESC LIMIT 20`,
    )
      .bind(sessionHash)
      .all<SavedProjectRow>();
    return results || [];
  } catch {
    return [];
  }
}

export async function saveProjectMetadata(
  env: Env,
  sessionHash: string,
  proj: {
    projectId: string;
    title: string;
    sourceLanguage: string;
    targetLanguage: string;
    durationSec: number;
    captionCount: number;
    styleJson: string;
    segmentsJson: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (!env.DB) return { ok: false, error: "D1 database not bound." };
  if (proj.segmentsJson.length + proj.styleJson.length > 262_144) {
    return { ok: false, error: "Subtitle project metadata exceeds 256 KB sync cap (videos are never stored in D1)." };
  }
  const nowIso = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO saved_projects (project_id, session_hash, title, source_language, target_language, duration_sec, caption_count, style_json, segments_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(project_id, session_hash) DO UPDATE SET
         title = excluded.title,
         source_language = excluded.source_language,
         target_language = excluded.target_language,
         duration_sec = excluded.duration_sec,
         caption_count = excluded.caption_count,
         style_json = excluded.style_json,
         segments_json = excluded.segments_json,
         updated_at = excluded.updated_at`,
    )
      .bind(
        proj.projectId,
        sessionHash,
        proj.title.slice(0, 120),
        proj.sourceLanguage.slice(0, 16),
        proj.targetLanguage.slice(0, 16),
        Math.max(0, proj.durationSec),
        Math.max(0, proj.captionCount),
        proj.styleJson,
        proj.segmentsJson,
        nowIso,
      )
      .run();
    // Enforce max 20 synced projects per anonymous session to keep free 500 MB DB lean
    await env.DB.prepare(
      `DELETE FROM saved_projects WHERE session_hash = ? AND project_id NOT IN (
         SELECT project_id FROM saved_projects WHERE session_hash = ? ORDER BY updated_at DESC LIMIT 20
       )`,
    )
      .bind(sessionHash, sessionHash)
      .run();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Database write failed." };
  }
}

export async function deleteSavedProject(env: Env, sessionHash: string, projectId: string): Promise<boolean> {
  if (!env.DB) return false;
  try {
    await env.DB.prepare(`DELETE FROM saved_projects WHERE session_hash = ? AND project_id = ?`)
      .bind(sessionHash, projectId)
      .run();
    return true;
  } catch {
    return false;
  }
}

export async function getUserPreferences(env: Env, sessionHash: string): Promise<Record<string, unknown> | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT preferred_target_lang, preferred_caption_mode, theme, updated_at
       FROM user_preferences WHERE session_hash = ?`,
    )
      .bind(sessionHash)
      .first<Record<string, unknown>>();
    return row || null;
  } catch {
    return null;
  }
}

export async function saveUserPreferences(
  env: Env,
  sessionHash: string,
  prefs: { targetLang: string; captionMode: string; theme: string },
): Promise<boolean> {
  if (!env.DB) return false;
  try {
    await env.DB.prepare(
      `INSERT INTO user_preferences (session_hash, preferred_target_lang, preferred_caption_mode, theme, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(session_hash) DO UPDATE SET
         preferred_target_lang = excluded.preferred_target_lang,
         preferred_caption_mode = excluded.preferred_caption_mode,
         theme = excluded.theme,
         updated_at = excluded.updated_at`,
    )
      .bind(
        sessionHash,
        prefs.targetLang.slice(0, 16),
        prefs.captionMode.slice(0, 24),
        prefs.theme.slice(0, 16),
        new Date().toISOString(),
      )
      .run();
    return true;
  } catch {
    return false;
  }
}
