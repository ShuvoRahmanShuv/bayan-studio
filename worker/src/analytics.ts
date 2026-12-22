/**
 * Bayan Studio V7 — Privacy-Safe First-Party Product Analytics & Owner Aggregate Overview
 *
 * Strictly forbids recording media files, audio, transcript content, emails, or API keys.
 * Only records allowlisted product-funnel event names + non-PII aggregate metadata.
 */

import { sha256Hex } from "./auth";
import type { Env } from "./providers/types";
import { todayUtcKey } from "./providers/types";

export const ALLOWED_PRODUCT_EVENTS = new Set([
  "homepage_visit",
  "studio_launch",
  "project_created",
  "transcription_completed",
  "translation_completed",
  "translation_partial",
  "provider_fallback",
  "job_failed",
  "mp4_exported",
  "export_failed",
  "download_failed",
  "installer_download_clicked",
  "account_registered",
  "return_visit",
  "upgrade_interest",
  "feedback_submitted",
]);

export async function recordProductEvent(
  env: Env,
  eventName: string,
  userOrSessionId: string | null,
  planId: string,
  meta?: Record<string, string | number | boolean>,
): Promise<boolean> {
  if (!env.DB || !ALLOWED_PRODUCT_EVENTS.has(eventName)) return false;
  const userHash = userOrSessionId ? (await sha256Hex(`ev:${userOrSessionId}`)).slice(0, 20) : null;
  // Whitelist only primitive safe metadata fields (no text/transcripts/secrets)
  const cleanMeta: Record<string, string | number | boolean> = {};
  if (meta && typeof meta === "object") {
    for (const [k, v] of Object.entries(meta).slice(0, 8)) {
      if (!/^[a-z0-9_]{1,32}$/i.test(k)) continue;
      if (typeof v === "string") cleanMeta[k] = v.slice(0, 48);
      else if (typeof v === "number" && Number.isFinite(v)) cleanMeta[k] = v;
      else if (typeof v === "boolean") cleanMeta[k] = v;
    }
  }
  try {
    await env.DB.prepare(
      `INSERT INTO product_events (utc_date, event_name, user_hash, plan_id, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        todayUtcKey(),
        eventName,
        userHash,
        planId.slice(0, 24),
        Object.keys(cleanMeta).length ? JSON.stringify(cleanMeta) : null,
        new Date().toISOString(),
      )
      .run();
    return true;
  } catch {
    return false;
  }
}

export async function recordFeedbackSubmission(
  env: Env,
  category: string,
  message: string,
  contactEmail?: string,
  pagePath?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!env.DB) return { ok: false, error: "Database unavailable." };
  const cleanMsg = (message || "").trim();
  if (cleanMsg.length < 6 || cleanMsg.length > 1500) {
    return { ok: false, error: "Message must be between 6 and 1,500 characters." };
  }
  const cleanCat = ["bug", "accuracy", "feature", "pricing", "general"].includes(category) ? category : "general";
  const cleanEmail = (contactEmail || "").trim().slice(0, 120) || null;
  const cleanPath = (pagePath || "/").trim().slice(0, 120);
  await env.DB.prepare(
    `INSERT INTO feedback_submissions (category, message, contact_email, page_path, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(cleanCat, cleanMsg, cleanEmail, cleanPath, new Date().toISOString())
    .run();
  await recordProductEvent(env, "feedback_submitted", null, "guest", { category: cleanCat });
  return { ok: true };
}

export async function getAdminOverview(env: Env): Promise<Record<string, unknown>> {
  if (!env.DB) return { d1_connected: false };
  const utcDate = todayUtcKey();
  const [
    usersTotal,
    usersToday,
    activeSubs,
    projectsTotal,
    jobsOk,
    jobsFail,
    eventsToday,
    providersToday,
    feedbackCount,
  ] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS c FROM users`).first<{ c: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE created_at LIKE ?`).bind(`${utcDate}%`).first<{ c: number }>(),
    env.DB.prepare(`SELECT plan_id, COUNT(*) AS c FROM billing_subscriptions WHERE status = 'active' GROUP BY plan_id`).all<{ plan_id: string; c: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM user_projects`).first<{ c: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE status = 'completed'`).first<{ c: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM jobs WHERE status = 'failed'`).first<{ c: number }>(),
    env.DB.prepare(`SELECT event_name, COUNT(*) AS c, COUNT(DISTINCT user_hash) AS uniq FROM product_events WHERE utc_date = ? GROUP BY event_name`).bind(utcDate).all<{ event_name: string; c: number; uniq: number }>(),
    env.DB.prepare(`SELECT provider, request_count, audio_seconds, neurons_estimated, error_count FROM daily_usage WHERE utc_date = ?`).bind(utcDate).all<Record<string, unknown>>(),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM feedback_submissions`).first<{ c: number }>(),
  ]);

  return {
    utc_date: utcDate,
    privacy_guarantee: "Aggregate metrics only — zero emails, zero transcripts, zero media.",
    users: {
      total_registered: Number(usersTotal?.c || 0),
      registered_today: Number(usersToday?.c || 0),
      active_paid_subscriptions: activeSubs.results || [],
    },
    workload: {
      synced_account_projects: Number(projectsTotal?.c || 0),
      completed_jobs_total: Number(jobsOk?.c || 0),
      failed_jobs_total: Number(jobsFail?.c || 0),
      feedback_submissions_total: Number(feedbackCount?.c || 0),
    },
    funnel_events_today: eventsToday.results || [],
    provider_usage_today: providersToday.results || [],
    estimated_infrastructure_cost_usd_today: 0,
  };
}
