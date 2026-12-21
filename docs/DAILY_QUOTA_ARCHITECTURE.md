# Bayan Studio v8.3.0 — Daily Quota & Entitlement Architecture

**Implementation Files:**
- Migration: `worker/migrations/0003_v83_daily_quotas_security.sql`
- Quota Engine: `worker/src/dailyQuota.ts`
- Security & Signed Guest Tokens: `worker/src/security.ts`
- API Endpoints: `worker/src/index.ts` (`/v1/guest/session`, `/v1/usage/daily`, `/v1/plans`, `/v1/transcribe-chunk`, `/v1/translate-segments`)
- Frontend Clients & UI: `frontend/src/engine/cloudAiClient.ts`, `frontend/src/engine/accountClient.ts`, `frontend/src/main.ts`, `frontend/studio/index.html`

---

## 1. Processing-Minute Definition (Authoritative Rule)

1. **Unit:** `1 processing minute = 60 seconds` of source audio duration, measured server-side from actual ASR duration (`Math.max(asr.durationSec, declaredDurationSec, 5)` capped per 90s chunk).
2. **Counted Once:** A chunk that runs **both** speech recognition (ASR) and subtitle translation (MT) is debited **once** for its source audio seconds — never double-charged.
3. **Zero Charge on Failures or Retries:** Every chunk passes through a strict **Reserve → Execute → Settle / Refund** lifecycle. If an upstream AI provider fails, times out, returns 429/503, or rejects target-language validation, `releaseDailyAudioQuota()` immediately refunds 100% of reserved seconds and frees the concurrency slot.
4. **Idempotent Deduplication:** Reservation keys (`res:<identityKey>:<jobId>:<chunkIndex>`) and chunk response caches (`idem:v83:<identityKey>:<jobId>:<chunkIndex>:<src>:<tgt>:<route>`) guarantee that network retries never double-charge and never bleed across users.
5. **Server-Authoritative Only:** The browser never submits or calculates its own remaining quota. `GET /v1/usage/daily`, `GET /v1/auth/me`, and every `POST /v1/transcribe-chunk` response return the authoritative server ledger snapshot.

---

## 2. Five Independent Control Layers

| Layer | Enforcement Scope | Mechanism | Failure / Limit Response |
|---|---|---|---|
| **Layer 1: Per-Identity Daily Allowance** | Signed Guest (`guest:<hash>`) or Account (`user:<id>`) | `daily_usage_ledger(identity_key, utc_date)` | `429 DAILY_QUOTA_EXHAUSTED` + `resets_at_utc` + `06:00 AM BST` |
| **Layer 2: Global Shared Cloud Budget** | Whole Worker deployment | `daily_usage` (Cloudflare `9,200` Neurons/day, Groq `26,000 s/day`, Azure `16,500 s/mo`, OpenRouter `45 req/day`) | `429 QUOTA_EXHAUSTED` (zero paid fallback, zero user charge) |
| **Layer 3: Per-Identity Concurrency Lock** | Active in-flight jobs per identity | `daily_usage_ledger.in_flight_jobs < max_concurrent_jobs` (`1` Guest, `2` Free/Creator, `3` Pro) + 120s stale-lock auto-reclaim | `429 CONCURRENT_JOB_LIMIT` / `409 DUPLICATE_IN_FLIGHT` |
| **Layer 4: Guest Network Anti-Bypass Ceiling** | Hashed IPv4/IPv6 (`ip_daily_usage`) | Secondary daily guest ceiling (`GUEST_IP_DAILY_AUDIO_SEC_CAP = 3600s` = 60 min/day per shared IP) | `429 IP_GUEST_DAILY_LIMIT` (stops cookie-clearing bypass while allowing household NAT) |
| **Layer 5: Endpoint Rate Limiting** | Auth, guest mint, re-translate, feedback, events, admin | Sliding-window `security_rate_limits` table with lockouts | `429 RATE_LIMITED` / `ACCOUNT_LOGIN_LOCKED` + `Retry-After` |

---

## 3. Daily Reset Semantics (UTC Internal + Bangladesh Time Display)

- **Internal Ledger Key:** `utc_date = YYYY-MM-DD` (UTC). At `00:00:00Z`, every identity automatically starts a fresh daily row with `0` used seconds while preserving historical daily rows for audit and analytics.
- **Timezone Conversion:**
  - `resets_at_utc`: ISO-8601 next midnight UTC (e.g., `2026-12-22T00:00:00.000Z`).
  - `resets_at_bst_label`: `"06:00 AM BST (Bangladesh, UTC+6)"`.
  - Frontend `formatDailyResetLabel()` renders local browser time via `Intl.DateTimeFormat` alongside `06:00 AM BST` (and directly `"Resets 06:00 AM BST (00:00 UTC)"` for `Asia/Dhaka` devices).

---

## 4. Database Schema Additions (`0003_v83_daily_quotas_security.sql`)

All tables are strictly additive (`CREATE TABLE IF NOT EXISTS`) so existing V6/V7 users, sessions, and projects remain intact:
- `plan_daily_configs`: stores live `daily_audio_minutes`, roadmap `target_daily_audio_minutes`, `monthly_fair_use_minutes`, `max_concurrent_jobs`, `one_time_price_usd`, `credit_pack_minutes`, and `cloud_pool_tier`.
- `daily_usage_ledger`: tracks `audio_seconds_used`, `audio_seconds_reserved`, `jobs_completed`, `jobs_failed`, `in_flight_jobs`, and `translation_only_reqs` per `(identity_key, utc_date)`.
- `ip_daily_usage`: tracks anonymous guest seconds per `(ip_hash, utc_date)` to stop cookie-clearing quota evasion without invasive browser fingerprinting.
- `usage_reservations`: tracks each `(reservation_key)` state (`reserved` → `settled` or `released`).
- `user_credit_balances`: stores non-expiring one-time Pay-As-You-Go credit seconds (deducted only for overflow past a user's daily allowance).
- `job_owners`: maps `job_id → owner_key` (`user:<id>` or `guest:<hash>`) to isolate `GET /v1/jobs/:jobId`.

---

## 5. Guest-to-Account Transition & BYOK

- **Guest → Account Sign-In:** When a Guest registers or signs in, requests switch immediately from `guest:<hash>` (`30 min/day`, `1` concurrent job) to `user:<userId>` (`60 min/day`, `2` concurrent jobs, `30` opt-in cloud projects). Local IndexedDB projects on the device remain intact.
- **Session-Only BYOK:** When a user supplies their own provider key (`X-Bayan-BYOK-*` stored only in `sessionStorage`, never saved in D1 or logged), their own provider quota applies and Bayan Studio's daily shared ledger is not debited.

---

## 6. V8.4.0 Reliability & Completeness Parity Updates

- **Zero Charge & Zero Stale Cache on Incomplete Translation (`status: "partial_translation"`):** In V8.4.0, `POST /v1/transcribe-chunk` validates 100% per-segment translation completeness (`validateSegmentTranslationCompleteness`). Only chunks with complete translations are written to the 15-minute D1 `chunk_cache` idempotency store, ensuring that a subsequent retry or targeted missing-segment repair (`POST /v1/translate-segments`) never replays an incomplete cached payload.
- **Per-Chunk Local Resume & Single-Count Billing:** Because interrupted multi-chunk jobs resume from saved local chunk checkpoints (`frontend/src/engine/cloudAiClient.ts`) rather than restarting at chunk 0, already-completed chunks are not re-uploaded or re-billed against a user's `30 min/day` (Guest) or `60 min/day` (Free Account) allowance.
- **Version Discovery:** `GET /v1/version` exposes `api_version: "8.4.0"`, `min_compatible_client: "8.0.0"`, and `translation_completeness_enforced: true` alongside `GET /v1/usage/daily` and `GET /v1/plans`.
