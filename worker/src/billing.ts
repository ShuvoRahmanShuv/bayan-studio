/**
 * Bayan Studio v8.3.0 — Paddle Billing Merchant-of-Record Integration (Pre-Launch / Sandbox Ready)
 *
 * Strictly zero live charges until Paddle verification completes and checkout is enabled by owner.
 * Supports:
 * - Creator subscription ($2.99/mo or $26.99/yr · pre-launch)
 * - Pro Studio subscription ($5.99/mo or $54.99/yr · pre-launch)
 * - Optional One-Time Credit Pack ($1.99 one-time for 300 processing minutes · pre-launch)
 *
 * Security:
 * - Verifies `Paddle-Signature: ts=...;h1=...` via HMAC-SHA256 + 5-minute replay window + constant-time comparison.
 * - Enforces idempotent event deduplication via `billing_webhook_events(event_id PRIMARY KEY)`.
 */

import { grantUserCreditMinutes } from "./dailyQuota";
import type { Env } from "./providers/types";
import { timingSafeEqualStr } from "./security";

function hexFromBytes(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyPaddleSignature(
  secret: string,
  signatureHeader: string | null,
  rawBody: string,
): Promise<{ valid: boolean; reason?: string }> {
  if (!secret) return { valid: false, reason: "PADDLE_WEBHOOK_SECRET not configured" };
  if (!signatureHeader) return { valid: false, reason: "Missing Paddle-Signature header" };

  let ts = "";
  const h1List: string[] = [];
  for (const part of signatureHeader.split(";")) {
    const [k, v] = part.trim().split("=");
    if (k === "ts" && v) ts = v;
    if (k === "h1" && v) h1List.push(v);
  }
  if (!ts || !h1List.length) {
    return { valid: false, reason: "Malformed Paddle-Signature header" };
  }
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return { valid: false, reason: "Webhook timestamp outside 5-minute replay window" };
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${ts}:${rawBody}`));
  const expected = hexFromBytes(new Uint8Array(sigBuf));
  const matched = h1List.some((h) => timingSafeEqualStr(h.toLowerCase(), expected.toLowerCase()));
  return matched ? { valid: true } : { valid: false, reason: "HMAC signature mismatch" };
}

export async function processPaddleWebhookEvent(
  env: Env,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; duplicate?: boolean; action?: string }> {
  if (!env.DB) return { ok: false, action: "db_missing" };
  const eventId = String(payload.event_id || "").trim();
  const eventType = String(payload.event_type || "").trim();
  if (!eventId || !eventType) return { ok: false, action: "missing_event_fields" };

  const existing = await env.DB.prepare(
    `SELECT event_id FROM billing_webhook_events WHERE event_id = ?`,
  )
    .bind(eventId)
    .first();
  if (existing) {
    return { ok: true, duplicate: true, action: "already_processed" };
  }

  const nowIso = new Date().toISOString();
  const data = (payload.data || {}) as Record<string, unknown>;
  const customData = (data.custom_data || {}) as Record<string, unknown>;
  const userId = String(customData.bayan_user_id || "").trim();
  const planId = String(customData.bayan_plan_id || "creator").trim();
  const subId = String(data.id || "").trim();
  const customerId = String(data.customer_id || "").trim() || null;
  const status = String(data.status || "active").toLowerCase();
  const nextBilledAt = String(data.next_billed_at || "") || null;
  const environment = (env.PADDLE_ENVIRONMENT || "sandbox").toLowerCase();

  let action = "recorded_only";
  if (userId) {
    const userExists = await env.DB.prepare(`SELECT user_id FROM users WHERE user_id = ?`)
      .bind(userId)
      .first();

    if (userExists) {
      if (eventType === "transaction.completed" && planId === "credit_pack") {
        // One-time $1.99 Pay-As-You-Go Credit Pack = 300 minutes (never expires)
        const granted = await grantUserCreditMinutes(env, userId, 300);
        action = granted ? "credit_pack_granted_300m" : "credit_pack_grant_failed";
      } else if (
        subId &&
        (eventType === "subscription.activated" ||
          eventType === "subscription.updated" ||
          eventType === "subscription.created")
      ) {
        const mappedPlan = planId === "pro" ? "pro" : "creator";
        const effectivePlan = status === "active" || status === "trialing" ? mappedPlan : "free";
        await env.DB.prepare(
          `INSERT INTO billing_subscriptions (subscription_id, user_id, provider, environment, customer_id, plan_id, status, current_period_end, updated_at)
           VALUES (?, ?, 'paddle', ?, ?, ?, ?, ?, ?)
           ON CONFLICT(subscription_id) DO UPDATE SET
             plan_id = excluded.plan_id,
             status = excluded.status,
             current_period_end = excluded.current_period_end,
             updated_at = excluded.updated_at`,
        )
          .bind(subId, userId, environment, customerId, mappedPlan, status, nextBilledAt, nowIso)
          .run();

        await env.DB.prepare(`UPDATE users SET plan_id = ?, updated_at = ? WHERE user_id = ?`)
          .bind(effectivePlan, nowIso, userId)
          .run();
        action = `plan_updated_to_${effectivePlan}`;
      } else if (subId && (eventType === "subscription.canceled" || eventType === "subscription.past_due")) {
        await env.DB.prepare(
          `UPDATE billing_subscriptions SET status = ?, updated_at = ? WHERE subscription_id = ?`,
        )
          .bind(status || "canceled", nowIso, subId)
          .run();
        await env.DB.prepare(`UPDATE users SET plan_id = 'free', updated_at = ? WHERE user_id = ?`)
          .bind(nowIso, userId)
          .run();
        action = "downgraded_to_free";
      }
    }
  }

  await env.DB.prepare(
    `INSERT INTO billing_webhook_events (event_id, provider, event_type, processed_at)
     VALUES (?, 'paddle', ?, ?)`,
  )
    .bind(eventId, eventType, nowIso)
    .run();

  return { ok: true, action };
}
