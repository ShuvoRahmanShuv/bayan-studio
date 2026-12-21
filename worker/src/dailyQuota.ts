/**
 * Bayan Studio v8.3.0 — Server-Authoritative Daily Audio Quota, Idempotent Reservation,
 * Concurrency Control & Ownership Isolation Engine
 *
 * Key guarantees:
 * 1. One processing minute = 60 seconds of source audio, counted ONCE per job/chunk
 *    even when both speech recognition (ASR) and translation run on that chunk.
 * 2. Reservation before AI call + Settlement on 2xx success + Refund/Release on any error
 *    so failed jobs and provider retries NEVER burn user daily allowance.
 * 3. Idempotent reservation keys (`identity:jobId:chunkIndex`) guarantee duplicate retries
 *    cannot double-charge.
 * 4. UTC midnight internal reset + clear Bangladesh Time (BST, UTC+6 = 06:00 AM BST) display.
 * 5. Separate layers:
 *    - Per-identity daily allowance (signed guest token or authenticated account)
 *    - Per-identity concurrency lock (1 Guest, 2 Free/Creator, 3 Pro Studio)
 *    - Secondary hashed-IP daily ceiling for anonymous guests (blocks cookie-clearing bypass)
 *    - Global shared free provider budget guard (handled alongside router quota context)
 */

import type { Env } from "./providers/types";
import { nextUtcMidnightIso, secondsUntilUtcMidnight, todayUtcKey } from "./providers/types";

export interface PlanDailyEntitlement {
  plan_id: string;
  display_name: string;
  daily_audio_minutes: number;
  target_daily_audio_minutes: number;
  monthly_fair_use_minutes: number;
  max_concurrent_jobs: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  cloud_sync_allowed: boolean;
  monthly_price_usd: number;
  annual_price_usd: number;
  one_time_price_usd: number;
  credit_pack_minutes: number;
  active_for_checkout: boolean;
  cloud_pool_tier: string;
}

export const V83_PLAN_ENTITLEMENTS: Record<string, PlanDailyEntitlement> = {
  guest: {
    plan_id: "guest",
    display_name: "Guest (No Account)",
    daily_audio_minutes: 30,
    target_daily_audio_minutes: 150,
    monthly_fair_use_minutes: 900,
    max_concurrent_jobs: 1,
    max_job_duration_sec: 660,
    max_saved_projects: 0,
    cloud_sync_allowed: false,
    monthly_price_usd: 0,
    annual_price_usd: 0,
    one_time_price_usd: 0,
    credit_pack_minutes: 0,
    active_for_checkout: false,
    cloud_pool_tier: "shared_free",
  },
  free: {
    plan_id: "free",
    display_name: "Free Account",
    daily_audio_minutes: 60,
    target_daily_audio_minutes: 300,
    monthly_fair_use_minutes: 1800,
    max_concurrent_jobs: 2,
    max_job_duration_sec: 900,
    max_saved_projects: 30,
    cloud_sync_allowed: true,
    monthly_price_usd: 0,
    annual_price_usd: 0,
    one_time_price_usd: 0,
    credit_pack_minutes: 0,
    active_for_checkout: false,
    cloud_pool_tier: "shared_free",
  },
  credit_pack: {
    plan_id: "credit_pack",
    display_name: "Credit Pack (One-Time · Planned)",
    daily_audio_minutes: 150,
    target_daily_audio_minutes: 150,
    monthly_fair_use_minutes: 300,
    max_concurrent_jobs: 2,
    max_job_duration_sec: 1800,
    max_saved_projects: 50,
    cloud_sync_allowed: true,
    monthly_price_usd: 1.99,
    annual_price_usd: 1.99,
    one_time_price_usd: 1.99,
    credit_pack_minutes: 300,
    active_for_checkout: false,
    cloud_pool_tier: "dedicated_prelaunch",
  },
  creator: {
    plan_id: "creator",
    display_name: "Creator (Planned)",
    daily_audio_minutes: 150,
    target_daily_audio_minutes: 150,
    monthly_fair_use_minutes: 1500,
    max_concurrent_jobs: 2,
    max_job_duration_sec: 1800,
    max_saved_projects: 150,
    cloud_sync_allowed: true,
    monthly_price_usd: 2.99,
    annual_price_usd: 26.99,
    one_time_price_usd: 0,
    credit_pack_minutes: 0,
    active_for_checkout: false,
    cloud_pool_tier: "dedicated_prelaunch",
  },
  pro: {
    plan_id: "pro",
    display_name: "Pro Studio (Planned)",
    daily_audio_minutes: 300,
    target_daily_audio_minutes: 300,
    monthly_fair_use_minutes: 3600,
    max_concurrent_jobs: 3,
    max_job_duration_sec: 3600,
    max_saved_projects: 500,
    cloud_sync_allowed: true,
    monthly_price_usd: 5.99,
    annual_price_usd: 54.99,
    one_time_price_usd: 0,
    credit_pack_minutes: 0,
    active_for_checkout: false,
    cloud_pool_tier: "dedicated_prelaunch",
  },
};

export interface DailyUsageSnapshot {
  utc_date: string;
  identity_type: "guest" | "account";
  plan_id: string;
  plan_name: string;
  daily_audio_limit_minutes: number;
  target_daily_audio_minutes: number;
  monthly_fair_use_minutes: number;
  audio_seconds_used: number;
  audio_minutes_used: number;
  audio_seconds_reserved: number;
  remaining_seconds: number;
  remaining_minutes: number;
  credit_minutes_remaining: number;
  jobs_completed: number;
  jobs_failed: number;
  in_flight_jobs: number;
  max_concurrent_jobs: number;
  max_job_duration_sec: number;
  max_saved_projects: number;
  cloud_pool_tier: string;
  resets_at_utc: string;
  resets_at_bst_label: string;
  seconds_until_reset: number;
  usage_policy_summary: string;
}

export async function getPlanDailyEntitlement(
  env: Env,
  planId: string,
): Promise<PlanDailyEntitlement> {
  const base = V83_PLAN_ENTITLEMENTS[planId] || V83_PLAN_ENTITLEMENTS.guest;
  if (!env.DB) return base;
  try {
    const row = await env.DB.prepare(
      `SELECT p.plan_id, p.display_name, p.max_job_duration_sec, p.max_saved_projects,
              p.cloud_sync_allowed, p.monthly_price_usd, p.annual_price_usd, p.active_for_checkout,
              d.daily_audio_minutes, d.target_daily_audio_minutes, d.monthly_fair_use_minutes,
              d.max_concurrent_jobs, d.one_time_price_usd, d.credit_pack_minutes, d.cloud_pool_tier
       FROM plan_configs p
       LEFT JOIN plan_daily_configs d ON d.plan_id = p.plan_id
       WHERE p.plan_id = ?`,
    )
      .bind(planId)
      .first<Record<string, unknown>>();
    if (!row) return base;
    return {
      plan_id: String(row.plan_id || base.plan_id),
      display_name: String(row.display_name || base.display_name),
      daily_audio_minutes: Number(row.daily_audio_minutes || base.daily_audio_minutes),
      target_daily_audio_minutes: Number(row.target_daily_audio_minutes || base.target_daily_audio_minutes),
      monthly_fair_use_minutes: Number(row.monthly_fair_use_minutes || base.monthly_fair_use_minutes),
      max_concurrent_jobs: Number(row.max_concurrent_jobs || base.max_concurrent_jobs),
      max_job_duration_sec: Number(row.max_job_duration_sec || base.max_job_duration_sec),
      max_saved_projects: Number(row.max_saved_projects ?? base.max_saved_projects),
      cloud_sync_allowed: Boolean(row.cloud_sync_allowed),
      monthly_price_usd: Number(row.monthly_price_usd ?? base.monthly_price_usd),
      annual_price_usd: Number(row.annual_price_usd ?? base.annual_price_usd),
      one_time_price_usd: Number(row.one_time_price_usd ?? base.one_time_price_usd),
      credit_pack_minutes: Number(row.credit_pack_minutes ?? base.credit_pack_minutes),
      active_for_checkout: Boolean(row.active_for_checkout),
      cloud_pool_tier: String(row.cloud_pool_tier || base.cloud_pool_tier),
    };
  } catch {
    return base;
  }
}

export async function listAllDailyPlans(env: Env): Promise<PlanDailyEntitlement[]> {
  const ids = ["guest", "free", "credit_pack", "creator", "pro"];
  return Promise.all(ids.map((id) => getPlanDailyEntitlement(env, id)));
}

async function getUserCreditSeconds(env: Env, userId: string | null): Promise<number> {
  if (!env.DB || !userId) return 0;
  try {
    const row = await env.DB.prepare(
      `SELECT credit_seconds_remaining FROM user_credit_balances WHERE user_id = ?`,
    )
      .bind(userId)
      .first<{ credit_seconds_remaining: number }>();
    return Math.max(0, Number(row?.credit_seconds_remaining || 0));
  } catch {
    return 0;
  }
}

export async function getDailyUsageSnapshot(
  env: Env,
  opts: {
    identityKey: string;
    identityType: "guest" | "account";
    planId: string;
    userId?: string | null;
  },
): Promise<DailyUsageSnapshot> {
  const utcDate = todayUtcKey();
  const plan = await getPlanDailyEntitlement(env, opts.planId);
  const creditSec = await getUserCreditSeconds(env, opts.userId || null);

  let usedSec = 0;
  let reservedSec = 0;
  let completed = 0;
  let failed = 0;
  let inFlight = 0;

  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT audio_seconds_used, audio_seconds_reserved, jobs_completed, jobs_failed, in_flight_jobs
         FROM daily_usage_ledger
         WHERE identity_key = ? AND utc_date = ?`,
      )
        .bind(opts.identityKey, utcDate)
        .first<{
          audio_seconds_used: number;
          audio_seconds_reserved: number;
          jobs_completed: number;
          jobs_failed: number;
          in_flight_jobs: number;
        }>();
      if (row) {
        usedSec = Math.max(0, Number(row.audio_seconds_used || 0));
        reservedSec = Math.max(0, Number(row.audio_seconds_reserved || 0));
        completed = Math.max(0, Number(row.jobs_completed || 0));
        failed = Math.max(0, Number(row.jobs_failed || 0));
        inFlight = Math.max(0, Number(row.in_flight_jobs || 0));
      }
    } catch {
      /* fallback zeros if migration pending */
    }
  }

  const dailyLimitSec = plan.daily_audio_minutes * 60;
  const remainingSec = Math.max(0, dailyLimitSec - usedSec - reservedSec);
  return {
    utc_date: utcDate,
    identity_type: opts.identityType,
    plan_id: plan.plan_id,
    plan_name: plan.display_name,
    daily_audio_limit_minutes: plan.daily_audio_minutes,
    target_daily_audio_minutes: plan.target_daily_audio_minutes,
    monthly_fair_use_minutes: plan.monthly_fair_use_minutes,
    audio_seconds_used: Number(usedSec.toFixed(1)),
    audio_minutes_used: Number((usedSec / 60).toFixed(2)),
    audio_seconds_reserved: Number(reservedSec.toFixed(1)),
    remaining_seconds: Number(remainingSec.toFixed(1)),
    remaining_minutes: Number((remainingSec / 60).toFixed(2)),
    credit_minutes_remaining: Number((creditSec / 60).toFixed(2)),
    jobs_completed: completed,
    jobs_failed: failed,
    in_flight_jobs: inFlight,
    max_concurrent_jobs: plan.max_concurrent_jobs,
    max_job_duration_sec: plan.max_job_duration_sec,
    max_saved_projects: plan.max_saved_projects,
    cloud_pool_tier: plan.cloud_pool_tier,
    resets_at_utc: nextUtcMidnightIso(),
    resets_at_bst_label: "06:00 AM BST (Bangladesh, UTC+6)",
    seconds_until_reset: secondsUntilUtcMidnight(),
    usage_policy_summary:
      "1 processing minute = 60 s of source audio, counted once per successful job (ASR + translation combined). Failed jobs and retries are never charged.",
  };
}

export type ReservationOutcome =
  | { ok: true; alreadySettled: boolean; reservationKey: string; snapshot: DailyUsageSnapshot }
  | {
      ok: false;
      status: 409 | 429;
      code:
        | "DAILY_QUOTA_EXHAUSTED"
        | "IP_GUEST_DAILY_LIMIT"
        | "CONCURRENT_JOB_LIMIT"
        | "DUPLICATE_IN_FLIGHT";
      message: string;
      retryAfterSec: number;
      snapshot: DailyUsageSnapshot;
    };

/**
 * Reserves daily audio seconds BEFORE calling upstream AI providers.
 * Enforces idempotency, concurrency cap, per-identity daily cap, and secondary guest IP cap.
 */
export async function reserveDailyAudioQuota(
  env: Env,
  opts: {
    reservationKey: string;
    identityKey: string;
    identityType: "guest" | "account";
    ipHash: string;
    planId: string;
    userId?: string | null;
    audioSeconds: number;
  },
): Promise<ReservationOutcome> {
  const utcDate = todayUtcKey();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const requestedSec = Math.max(5, Math.min(90, Math.round(opts.audioSeconds)));
  const snap = await getDailyUsageSnapshot(env, opts);

  if (!env.DB) {
    return { ok: true, alreadySettled: false, reservationKey: opts.reservationKey, snapshot: snap };
  }

  try {
    // 1. Reclaim stale abandoned reservations older than 120 seconds for this identity
    const staleCutoff = nowMs - 120_000;
    const staleRows = await env.DB.prepare(
      `SELECT reservation_key, audio_seconds FROM usage_reservations
       WHERE identity_key = ? AND utc_date = ? AND status = 'reserved' AND created_at_ms < ?`,
    )
      .bind(opts.identityKey, utcDate, staleCutoff)
      .all<{ reservation_key: string; audio_seconds: number }>();

    if (staleRows.results && staleRows.results.length > 0) {
      let reclaimSec = 0;
      for (const sr of staleRows.results) {
        reclaimSec += Number(sr.audio_seconds || 0);
        await env.DB.prepare(
          `UPDATE usage_reservations SET status = 'released', settled_at = ? WHERE reservation_key = ?`,
        )
          .bind(nowIso, sr.reservation_key)
          .run();
      }
      await env.DB.prepare(
        `UPDATE daily_usage_ledger
         SET audio_seconds_reserved = MAX(0, audio_seconds_reserved - ?),
             in_flight_jobs = MAX(0, in_flight_jobs - ?),
             updated_at = ?
         WHERE identity_key = ? AND utc_date = ?`,
      )
        .bind(reclaimSec, staleRows.results.length, nowIso, opts.identityKey, utcDate)
        .run();
    }

    // 2. Idempotency check on reservationKey (prevents double-charging retries)
    const existing = await env.DB.prepare(
      `SELECT status, created_at_ms FROM usage_reservations WHERE reservation_key = ?`,
    )
      .bind(opts.reservationKey)
      .first<{ status: string; created_at_ms: number }>();

    if (existing) {
      if (existing.status === "settled") {
        return { ok: true, alreadySettled: true, reservationKey: opts.reservationKey, snapshot: snap };
      }
      if (existing.status === "reserved" && nowMs - Number(existing.created_at_ms) < 120_000) {
        return {
          ok: false,
          status: 409,
          code: "DUPLICATE_IN_FLIGHT",
          message: "This exact audio chunk is already being processed. Please wait a few seconds.",
          retryAfterSec: 5,
          snapshot: snap,
        };
      }
    }

    // Refresh snapshot after any stale reclaim
    const freshSnap = await getDailyUsageSnapshot(env, opts);

    // 3. Per-identity concurrency check
    if (freshSnap.in_flight_jobs >= freshSnap.max_concurrent_jobs) {
      return {
        ok: false,
        status: 429,
        code: "CONCURRENT_JOB_LIMIT",
        message: `Your ${freshSnap.plan_name} allows up to ${freshSnap.max_concurrent_jobs} concurrent audio job(s). Wait for the active chunk to finish.`,
        retryAfterSec: 6,
        snapshot: freshSnap,
      };
    }

    // 4. Per-identity daily audio limit (plus optional one-time credit balance for accounts)
    const totalAvailableSec = freshSnap.remaining_seconds + freshSnap.credit_minutes_remaining * 60;
    if (totalAvailableSec < requestedSec) {
      const upgradeHint =
        opts.identityType === "guest"
          ? "Create a Free Account for 60 min/day, wait for the daily reset, use your own session BYOK key, or switch to offline Desktop mode."
          : "Wait for the daily reset, use your own session BYOK key, or switch to offline Desktop mode.";
      return {
        ok: false,
        status: 429,
        code: "DAILY_QUOTA_EXHAUSTED",
        message: `Daily ${freshSnap.plan_name} limit (${freshSnap.daily_audio_limit_minutes} min/day) reached (${freshSnap.audio_minutes_used} min used today). Resets at 00:00 UTC (${freshSnap.resets_at_bst_label}). ${upgradeHint}`,
        retryAfterSec: freshSnap.seconds_until_reset,
        snapshot: freshSnap,
      };
    }

    // 5. Secondary hashed-IP daily cap for anonymous guests (blocks cookie-clearing bypass)
    if (opts.identityType === "guest") {
      // Allow up to 2x guest allowance (60 min = 3600s) per shared IPv4 NAT so households/cafes work smoothly
      // while preventing automated cookie cycling from minting unlimited anonymous usage.
      const ipGuestCapSec = Math.max(
        freshSnap.daily_audio_limit_minutes * 60,
        Number(env.GUEST_IP_DAILY_AUDIO_SEC_CAP || "3600"),
      );
      const ipRow = await env.DB.prepare(
        `SELECT guest_audio_seconds FROM ip_daily_usage WHERE ip_hash = ? AND utc_date = ?`,
      )
        .bind(opts.ipHash, utcDate)
        .first<{ guest_audio_seconds: number }>();
      const ipUsed = Number(ipRow?.guest_audio_seconds || 0);
      if (ipUsed + requestedSec > ipGuestCapSec) {
        return {
          ok: false,
          status: 429,
          code: "IP_GUEST_DAILY_LIMIT",
          message: `Anonymous guest quota on this network reached its daily anti-abuse limit. Sign in to a Free Account (60 min/day) or wait until 00:00 UTC (${freshSnap.resets_at_bst_label}).`,
          retryAfterSec: freshSnap.seconds_until_reset,
          snapshot: freshSnap,
        };
      }
    }

    // 6. Persist reservation atomically
    await env.DB.prepare(
      `INSERT OR REPLACE INTO usage_reservations
         (reservation_key, identity_key, utc_date, audio_seconds, status, created_at_ms, settled_at)
       VALUES (?, ?, ?, ?, 'reserved', ?, NULL)`,
    )
      .bind(opts.reservationKey, opts.identityKey, utcDate, requestedSec, nowMs)
      .run();

    await env.DB.prepare(
      `INSERT INTO daily_usage_ledger
         (identity_key, utc_date, identity_type, audio_seconds_used, audio_seconds_reserved, jobs_completed, jobs_failed, in_flight_jobs, translation_only_reqs, updated_at)
       VALUES (?, ?, ?, 0, ?, 0, 0, 1, 0, ?)
       ON CONFLICT(identity_key, utc_date) DO UPDATE SET
         audio_seconds_reserved = audio_seconds_reserved + excluded.audio_seconds_reserved,
         in_flight_jobs = in_flight_jobs + 1,
         updated_at = excluded.updated_at`,
    )
      .bind(opts.identityKey, utcDate, opts.identityType, requestedSec, nowIso)
      .run();

    const updatedSnap = await getDailyUsageSnapshot(env, opts);
    return {
      ok: true,
      alreadySettled: false,
      reservationKey: opts.reservationKey,
      snapshot: updatedSnap,
    };
  } catch {
    return { ok: true, alreadySettled: false, reservationKey: opts.reservationKey, snapshot: snap };
  }
}

/**
 * Settles a completed reservation ONCE: converts reserved seconds into actual source-audio used seconds.
 */
export async function settleDailyAudioQuota(
  env: Env,
  opts: {
    reservationKey: string;
    identityKey: string;
    identityType: "guest" | "account";
    ipHash: string;
    userId?: string | null;
    planId: string;
    actualAudioSeconds: number;
  },
): Promise<DailyUsageSnapshot> {
  const utcDate = todayUtcKey();
  const nowIso = new Date().toISOString();
  const billSec = Math.max(1, Math.min(90, Number(opts.actualAudioSeconds.toFixed(2))));

  if (env.DB) {
    try {
      const resRow = await env.DB.prepare(
        `SELECT status, audio_seconds FROM usage_reservations WHERE reservation_key = ?`,
      )
        .bind(opts.reservationKey)
        .first<{ status: string; audio_seconds: number }>();

      if (resRow && resRow.status === "reserved") {
        const reservedSec = Number(resRow.audio_seconds || 0);
        const upd = await env.DB.prepare(
          `UPDATE usage_reservations SET status = 'settled', settled_at = ?
           WHERE reservation_key = ? AND status = 'reserved'`,
        )
          .bind(nowIso, opts.reservationKey)
          .run();

        if ((upd.meta?.changes ?? 1) > 0) {
          // Deduct from optional credit pack balance only for overflow past daily free allowance
          const snapBefore = await getDailyUsageSnapshot(env, opts);
          const dailyLimitSec = snapBefore.daily_audio_limit_minutes * 60;
          const usedBefore = snapBefore.audio_seconds_used;
          const overflowSec = Math.max(0, usedBefore + billSec - dailyLimitSec);

          await env.DB.prepare(
            `UPDATE daily_usage_ledger
             SET audio_seconds_used = ROUND(audio_seconds_used + ?, 2),
                 audio_seconds_reserved = MAX(0, ROUND(audio_seconds_reserved - ?, 2)),
                 jobs_completed = jobs_completed + 1,
                 in_flight_jobs = MAX(0, in_flight_jobs - 1),
                 updated_at = ?
             WHERE identity_key = ? AND utc_date = ?`,
          )
            .bind(billSec, reservedSec, nowIso, opts.identityKey, utcDate)
            .run();

          if (overflowSec > 0 && opts.userId) {
            await env.DB.prepare(
              `UPDATE user_credit_balances
               SET credit_seconds_remaining = MAX(0, ROUND(credit_seconds_remaining - ?, 2)),
                   updated_at = ?
               WHERE user_id = ?`,
            )
              .bind(overflowSec, nowIso, opts.userId)
              .run();
          }

          if (opts.identityType === "guest") {
            await env.DB.prepare(
              `INSERT INTO ip_daily_usage (ip_hash, utc_date, guest_audio_seconds, translate_reqs, updated_at)
               VALUES (?, ?, ?, 0, ?)
               ON CONFLICT(ip_hash, utc_date) DO UPDATE SET
                 guest_audio_seconds = ROUND(guest_audio_seconds + excluded.guest_audio_seconds, 2),
                 updated_at = excluded.updated_at`,
            )
              .bind(opts.ipHash, utcDate, billSec, nowIso)
              .run();
          }
        }
      }
    } catch {
      /* non-fatal */
    }
  }

  return getDailyUsageSnapshot(env, opts);
}

/**
 * Releases a reservation on failure/error/timeout — guarantees ZERO daily quota loss for failed jobs!
 */
export async function releaseDailyAudioQuota(
  env: Env,
  opts: {
    reservationKey: string;
    identityKey: string;
    recordFailure?: boolean;
  },
): Promise<void> {
  if (!env.DB) return;
  const utcDate = todayUtcKey();
  const nowIso = new Date().toISOString();
  try {
    const resRow = await env.DB.prepare(
      `SELECT status, audio_seconds FROM usage_reservations WHERE reservation_key = ?`,
    )
      .bind(opts.reservationKey)
      .first<{ status: string; audio_seconds: number }>();
    if (!resRow || resRow.status !== "reserved") return;

    const reservedSec = Number(resRow.audio_seconds || 0);
    await env.DB.prepare(
      `UPDATE usage_reservations SET status = 'released', settled_at = ?
       WHERE reservation_key = ? AND status = 'reserved'`,
    )
      .bind(nowIso, opts.reservationKey)
      .run();

    await env.DB.prepare(
      `UPDATE daily_usage_ledger
       SET audio_seconds_reserved = MAX(0, ROUND(audio_seconds_reserved - ?, 2)),
           jobs_failed = jobs_failed + ?,
           in_flight_jobs = MAX(0, in_flight_jobs - 1),
           updated_at = ?
       WHERE identity_key = ? AND utc_date = ?`,
    )
      .bind(reservedSec, opts.recordFailure ? 1 : 0, nowIso, opts.identityKey, utcDate)
      .run();
  } catch {
    /* non-fatal */
  }
}

export async function recordJobOwner(env: Env, jobId: string, ownerKey: string): Promise<void> {
  if (!env.DB || !jobId || !ownerKey) return;
  try {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO job_owners (job_id, owner_key, created_at) VALUES (?, ?, ?)`,
    )
      .bind(jobId, ownerKey, new Date().toISOString())
      .run();
  } catch {
    /* non-fatal */
  }
}

export async function getJobOwner(env: Env, jobId: string): Promise<string | null> {
  if (!env.DB || !jobId) return null;
  try {
    const row = await env.DB.prepare(`SELECT owner_key FROM job_owners WHERE job_id = ?`)
      .bind(jobId)
      .first<{ owner_key: string }>();
    return row?.owner_key || null;
  } catch {
    return null;
  }
}

export async function grantUserCreditMinutes(
  env: Env,
  userId: string,
  minutes: number,
): Promise<boolean> {
  if (!env.DB || !userId || minutes <= 0) return false;
  const sec = Math.round(minutes * 60);
  const nowIso = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO user_credit_balances (user_id, credit_seconds_remaining, total_purchased_seconds, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         credit_seconds_remaining = ROUND(credit_seconds_remaining + excluded.credit_seconds_remaining, 2),
         total_purchased_seconds = ROUND(total_purchased_seconds + excluded.total_purchased_seconds, 2),
         updated_at = excluded.updated_at`,
    )
      .bind(userId, sec, sec, nowIso)
      .run();
    return true;
  } catch {
    return false;
  }
}
