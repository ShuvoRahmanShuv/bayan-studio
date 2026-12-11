# Bayan Studio V7 — Monetization Strategy, Unit Economics & Paddle Readiness

**Last Updated:** 2026-12-11  
**Current Billing State:** Pre-launch (`checkout_live: false`, zero paid fallback, `$0` active infrastructure spend).

---

## 1. Per-Audio-Minute Cost Model (Verified Provider Pricing)

Because Bayan Studio keeps **raw video decoding and burned-in MP4 rendering 100% local on the user's device**, Bayan Studio incurs **$0 video storage cost** and **$0 cloud video rendering cost**. Variable cost scales strictly with extracted audio minutes and subtitle text tokens.

| Cost Component | Free Tier / Current Spend | Paid Production Unit Cost (Scale Reference) | Estimated Cost per Audio Minute (Paid Scale) |
|---|---|---|---|
| **ASR — Groq Whisper Large-v3 Turbo** | Shared org free quota (`$0`) | `$0.04 / audio hour` (10 s min/req) | `$0.00067 / min` |
| **ASR — Groq Whisper Large-v3** | Shared org free quota (`$0`) | `$0.111 / audio hour` (10 s min/req) | `$0.00185 / min` |
| **ASR — Cloudflare Workers AI** | `10,000 Neurons / day` free (`$0`) | `$0.011 / 1,000 Neurons` beyond free tier | `~$0.0005 – $0.0015 / min` (model-dependent) |
| **MT — Contextual LLM Translation** (`~150 words/min` ≈ `~350–500` total tokens/min) | Shared Groq / Cloudflare free pools (`$0`) | `~$0.15 – $0.60 / 1M tokens` (fast open-weight models) | `~$0.0002 – $0.0008 / min` |
| **Cloudflare Pages + Workers + D1** | Free tier (`100k` req/day, `5 GB` D1, unlimited Pages static bandwidth) | Workers Paid `$5/mo` only after free limits exceeded | `~$0.0000 / min` at early scale |
| **Raw Video Storage & MP4 Render** | Local on user device (`$0`) | Local on user device (`$0`) | **`$0.0000 / min`** |

### Blended Worst-Case Variable AI Cost per Audio Minute (Paid Tier)
- **Fast path (Groq Turbo + LLM MT):** `~$0.0012 / min`
- **High-accuracy path (Groq Large-v3 + LLM MT + retries/re-translations):** `~$0.00265 / min`

---

## 2. Tier Architecture & Unit Economics (DB-Driven in `plan_configs`)

All quota enforcement lives server-side in Cloudflare D1 (`plan_configs` + `account_usage`) and cannot be bypassed from browser storage.

| Plan ID | Price | Status | Quota | Paddle MoR Fee (`5% + $0.50`) | Net Revenue | Worst-Case AI Variable Cost (100% Usage on Large-v3) | Gross Margin (100% Utilization) |
|---|---|---|---|---|---|---|---|
| `guest` | `$0` | **Live** | `15 chunks / day` (`15 min/mo` cap) | `$0` | `$0` | Covered by shared free pools (hard-capped, zero paid fallback) | N/A |
| `free` | `$0` | **Live** | `30 min / mo` (`30 chunks / day`) | `$0` | `$0` | Covered by shared free pools + BYOK option | N/A |
| `creator` | `$9 / mo` (`$84/yr`) | **Planned (`active_for_checkout = 0`)** | `300 min / mo` | `$0.95` (`10.6%`) | `$8.05` | `300 × $0.00265 = $0.80` | **`$7.25` (~90%)** |
| `pro` | `$24 / mo` (`$228/yr`) | **Planned (`active_for_checkout = 0`)** | `1,200 min / mo` | `$1.70` (`7.1%`) | `$22.30` | `1,200 × $0.00265 = $3.18` | **`$19.12` (~86%)** |

> **Break-even note:** Even assuming **100% quota utilization** on the most expensive Whisper Large-v3 route plus retries, **1 paid Creator subscriber** covers Cloudflare Workers Paid (`$5/mo`) if traffic ever exceeds Cloudflare's free daily request limit. Annual billing (e.g., `$84/yr` Creator, `$216/yr` Pro) can later reduce Paddle's fixed `$0.50` per-transaction drag from `10.6%` to `~5.6%`.

---

## 3. Paddle Merchant of Record Readiness (Bangladesh Founder)

**Why Paddle Billing (and NOT Lemon Squeezy):**
- **Official Bangladesh Support:** Paddle officially supports Bangladesh as a seller jurisdiction for software/SaaS products and acts as the Merchant of Record (MoR), automatically handling global VAT/GST/sales tax registration, collection, and remittance (including 15% Bangladesh B2C digital VAT).
- **Zero Monthly Fixed Cost:** Standard pay-as-you-go fee is `5% + $0.50` per completed transaction (`$0` when no payments occur).
- **Payout Options for Bangladesh:**
  - Monthly payouts between the 1st and 15th once balance reaches the `$100` threshold.
  - **Payoneer:** `$0` fee on Paddle's side (standard Payoneer withdrawal/FX fees apply) — recommended for smaller early payouts.
  - **Wire Transfer (SWIFT):** `$15` fixed Paddle wire fee plus intermediary/local Bangladeshi bank fees — better suited for larger consolidated payouts.
- **Lemon Squeezy Excluded:** Explicitly excluded to avoid redundant MoR onboarding and focus exclusively on Paddle Billing.

### Implemented Backend Billing Readiness (`worker/src/billing.ts`)
- Endpoint: `POST /v1/billing/webhooks/paddle`
- Cryptographic verification: Parses `Paddle-Signature: ts=...;h1=...`, enforces a 5-minute timestamp replay window, computes HMAC-SHA256 over `${ts}:${rawBody}`, and compares via constant-time hex comparison.
- Idempotency: Persists `event_id` in `billing_webhook_events` so retried webhooks never double-apply changes.
- Lifecycle sync: Updates `billing_subscriptions` and `users.plan_id` on `subscription.activated`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, and refund events.
- Safety gate: Returns `503 WEBHOOK_NOT_CONFIGURED` until the owner configures `PADDLE_WEBHOOK_SECRET` and switches `PADDLE_ENVIRONMENT=production`.

### Owner Approval & Verification Checklist (Required Before Activating Live Checkout)
1. Register a free Paddle Sandbox account first (zero charges) and test webhook delivery against `POST https://bayan-studio-api.bayan-studio.workers.dev/v1/billing/webhooks/paddle` after setting `PADDLE_WEBHOOK_SECRET` via `npx wrangler secret put PADDLE_WEBHOOK_SECRET`.
2. Ensure public pages required by Paddle domain review remain live and accurate:
   - Homepage (`/`), Pricing (`/pricing/`), Privacy (`/privacy/`), Contact (`/contact/`), and explicit Terms/Refund language (add a dedicated `/terms/` page before submitting for live Paddle approval if using a custom domain).
3. Complete founder identity/business verification (NID/passport, Bangladesh bank or Payoneer payout details) directly inside the Paddle dashboard — never share documents or API secrets in chat.
4. Set `active_for_checkout = 1` in D1 `plan_configs` and configure `PADDLE_ENVIRONMENT=production` only after Paddle grants live production approval.
