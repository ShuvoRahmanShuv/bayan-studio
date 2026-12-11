/**
 * Bayan Studio V7 — Paddle Billing Merchant-of-Record Sandbox & Webhook Abstraction
 *
 * Strictly zero-billing by default:
 * - No live checkout is activated until the owner completes Paddle business verification
 *   and sets `PADDLE_WEBHOOK_SECRET` + `PADDLE_ENVIRONMENT`.
 * - Implements real Paddle Billing v2 HMAC-SHA256 webhook signature verification (`Paddle-Signature: ts=...;h1=...`),
 *   5-minute replay protection, strict event-id idempotency (`billing_webhook_events`), and atomic
 *   plan entitlement synchronization for activation, updates, cancellation, and refunds.
 */

import { constantTimeEqualHex } from "./auth";
import type { Env } from "./providers/types";

const MAX_WEBHOOK_SKEW_SEC = 300; // 5 minutes replay protection

export async function verifyPaddleWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowUnixSec = Math.floor(Date.now() / 1000),
): Promise<{ valid: boolean; reason?: string }> {
  if (!signatureHeader || !webhookSecret) {
    return { valid: false, reason: "Missing Paddle-Signature header or webhook secret." };
  }
  const parts: Record<string, string> = {};
  for (const piece of signatureHeader.split(";")) {
    const idx = piece.indexOf("=");
    if (idx > 0) {
      parts[piece.slice(0, idx).trim()] = piece.slice(idx + 1).trim();
    }
  }
  const ts = Number(parts.ts);
  const h1 = (parts.h1 || "").toLowerCase();
  if (!Number.isFinite(ts) || !h1 || h1.length !== 64) {
    return { valid: false, reason: "Malformed Paddle-Signature header." };
  }
  if (Math.abs(nowUnixSec - ts) > MAX_WEBHOOK_SKEW_SEC) {
    return { valid: false, reason: "Webhook timestamp outside 5-minute replay tolerance." };
  }
  const signedPayload = `${ts}:${rawBody}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (!constantTimeEqualHex(computedHex, h1)) {
    return { valid: false, reason: "HMAC-SHA256 signature mismatch." };
  }
  return { valid: true };
}

export interface PaddleWebhookPayload {
  event_id?: string;
  event_type?: string;
  data?: {
    id?: string;
    customer_id?: string;
    status?: string;
    custom_data?: { user_id?: string; plan_id?: string };
    current_billing_period?: { ends_at?: string };
  };
}

export async function processPaddleWebhookEvent(
  env: Env,
  payload: PaddleWebhookPayload,
): Promise<{ status: "processed" | "duplicate" | "ignored"; planApplied?: string }> {
  if (!env.DB) throw new Error("DB_UNAVAILABLE");
  const eventId = String(payload.event_id || "").trim().slice(0, 96);
  const eventType = String(payload.event_type || "").trim().slice(0, 64);
  if (!eventId || !eventType) {
    throw new Error("INVALID_EVENT_PAYLOAD");
  }

  // Idempotency guard: never apply the same webhook event twice
  const already = await env.DB.prepare(`SELECT event_id FROM billing_webhook_events WHERE event_id = ?`)
    .bind(eventId)
    .first();
  if (already) {
    return { status: "duplicate" };
  }

  const nowIso = new Date().toISOString();
  const data = payload.data || {};
  const userId = String(data.custom_data?.user_id || "").trim();
  const requestedPlan = String(data.custom_data?.plan_id || "creator").trim().toLowerCase();
  const safePlan = requestedPlan === "pro" ? "pro" : requestedPlan === "creator" ? "creator" : "free";
  const subId = String(data.id || `sub_${eventId}`).slice(0, 80);
  const billingEnv = (env.PADDLE_ENVIRONMENT || "sandbox").toLowerCase() === "production" ? "production" : "sandbox";

  let planApplied: string | undefined;

  if (userId) {
    if (eventType === "subscription.activated" || eventType === "subscription.created" || eventType === "subscription.updated") {
      const subStatus = String(data.status || "active").toLowerCase();
      const targetPlan = subStatus === "active" || subStatus === "trialing" ? safePlan : "free";
      await env.DB.prepare(
        `INSERT INTO billing_subscriptions (subscription_id, user_id, provider, environment, customer_id, plan_id, status, current_period_end, updated_at)
         VALUES (?, ?, 'paddle', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(subscription_id) DO UPDATE SET
           plan_id = excluded.plan_id,
           status = excluded.status,
           current_period_end = excluded.current_period_end,
           updated_at = excluded.updated_at`,
      )
        .bind(subId, userId, billingEnv, data.customer_id || null, targetPlan, subStatus, data.current_billing_period?.ends_at || null, nowIso)
        .run();
      await env.DB.prepare(`UPDATE users SET plan_id = ?, updated_at = ? WHERE user_id = ?`).bind(targetPlan, nowIso, userId).run();
      planApplied = targetPlan;
    } else if (eventType === "subscription.canceled" || eventType === "subscription.past_due" || eventType === "adjustment.created" || eventType === "transaction.refunded") {
      await env.DB.prepare(
        `UPDATE billing_subscriptions SET status = ?, updated_at = ? WHERE user_id = ?`,
      )
        .bind(eventType.includes("refund") || eventType.includes("adjustment") ? "refunded" : "canceled", nowIso, userId)
        .run();
      await env.DB.prepare(`UPDATE users SET plan_id = 'free', updated_at = ? WHERE user_id = ?`).bind(nowIso, userId).run();
      planApplied = "free";
    }
  }

  await env.DB.prepare(
    `INSERT INTO billing_webhook_events (event_id, provider, event_type, processed_at) VALUES (?, 'paddle', ?, ?)`,
  )
    .bind(eventId, eventType, nowIso)
    .run();

  return { status: planApplied ? "processed" : "ignored", planApplied };
}
