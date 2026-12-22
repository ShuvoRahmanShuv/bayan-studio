# Bayan Studio v8.3.0 — Security & Daily-Quota Verification Test Results

**Execution Date:** December 21, 2026  
**Test Environment:** Isolated local `wrangler dev` (`v8.3.0`) + fresh local Miniflare D1 with migrations `0001` + `0002` + `0003` applied + live Cloudflare Pages preview `https://v8-3-preview.bayan-studio.pages.dev` (zero destructive tests executed against production).

---

## 1. Automated API Security & Daily Quota Regression Suite (`11/11 PASSED`)

**Command Executed:** `powershell -NoProfile -ExecutionPolicy Bypass -File run_v83_regression_harness.ps1`  
**Exit Code:** `0` (`SUMMARY: 11/11 passed, 0 failed`)

| # | Test Case | Expected Behavior | Observed Result | Status |
|---|---|---|---|---|
| **01** | Public `/v1/plans` & security response headers | `v8.3.0`, `checkout_live=false`, `guest=30m/day`, `free=60m/day`, `credit=$1.99`, `creator=$2.99`, `pro=$5.99`, `06:00 AM BST`, `X-Bayan-Retention: provider-disclosed`, `nosniff`, `DENY` | Exact match on all fields and headers | **PASS** |
| **02** | Unsigned `X-Bayan-Session` & tampered guest HMAC | `401 GUEST_TOKEN_REQUIRED` on `/v1/projects`, `/v1/translate-segments`; `401` on flipped HMAC signature | `unsigned=401`, `translate-unauth=401`, `tampered-hmac=401` | **PASS** |
| **03** | Signed guest tokens & Guest-to-Guest isolation | Guest A & Guest B mint signed `v1.g_...` tokens; Guest B cannot list or delete Guest A's saved project | Guest A/B strictly isolated (`0` leaked projects; delete ignored) | **PASS** |
| **04** | Weak password, Mass-assignment, User A/B IDOR & Unauth guards | `"password123"` -> `400`; `PATCH /v1/account` with `plan_id:"pro"` ignored; Bob accessing Alice's project -> `404`; unauth `/v1/account/*` & `/v1/admin/*` -> `401` | `weak=400`, `plan=free/60m`, `Bob IDOR=404/404/404`, `unauth=401` | **PASS** |
| **05** | CSRF & Origin allowlist enforcement | Evil `Origin` -> `403`; cookie mutation without `X-Bayan-Requested-With` -> `403`; cookie mutation with `X-Bayan-Requested-With: BayanStudio` -> `200` | `evil-origin=403`, `missing-csrf=403`, `valid-csrf=200` | **PASS** |
| **06** | Session rotation on password change & `logout-all` | Password change revokes prior tokens (`401/401`) and returns rotated token (`200`); `POST /v1/auth/logout-all` revokes active token (`401`) | `old=401/401`, `rotated=200`, `after logout-all=401` | **PASS** |
| **07** | Upload magic-byte checks, failed-job zero-charge refund & Job IDOR | Disguised SVG/HTML & PE `.exe` rejected (`415`); failed valid WAV chunk charges `0s` and leaves `in_flight_jobs=0`; `GET /v1/jobs/:id` Alice=`200`, Bob=`404`, Unauth=`401` | `SVG=415`, `PE=415`, `charged=0s`, `in_flight=0`, `Alice=200/Bob=404/Unauth=401` | **PASS** |
| **08** | Brute-force login & admin lockouts + Admin security dashboard | Rapid wrong passwords trigger `429 ACCOUNT_LOGIN_LOCKED`; wrong admin keys trigger `429 ADMIN_LOCKED`; valid admin key returns all recorded security event types | `login-lock=429`, `admin-lock=429`, 11 distinct event types logged | **PASS** |
| **09** | Paddle webhook HMAC-SHA256, 5-min replay guard & idempotent credit pack | Invalid signature -> `401`; 10-min-old signed payload -> `401`; fresh signed `credit_pack` -> `200` (`300m` credited); duplicate event -> `200 duplicate:true` (`300m` unchanged) | `bad-sig=401`, `replay=401`, `granted=300m`, `duplicate=idempotent(300m)` | **PASS** |
| **10** | SQL injection safety & frontend dist secret hygiene | SQLi payload in login -> `401` (zero DB errors); scan of 42 built files in `frontend/dist/` -> `0` secrets & GSC meta tag intact | `SQLi=401`, `42` dist files clean (`0` leaks), GSC tag present | **PASS** |
| **11** | Daily quota exhaustion, concurrency lock & cookie-clear IP cap | Exhausted guest (`1790s/1800s`) -> `429 DAILY_QUOTA_EXHAUSTED` + `06:00 AM BST`; active in-flight guest -> `429 CONCURRENT_JOB_LIMIT`; fresh guest token on exhausted IP -> `429 IP_GUEST_DAILY_LIMIT` | `daily-cap=429`, `concurrency=429`, `cookie-clear IP cap=429` | **PASS** |

---

## 2. Live Cloudflare Pages Preview Header, CSP & Visual QA (`https://v8-3-preview.bayan-studio.pages.dev`)

- **HTTP Headers Verified Live:**
  - `/` & `/pricing/`: `200 OK`, `Content-Security-Policy` present, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `COOP/COEP: null` (crawler-safe).
  - `/studio/`: `200 OK`, `CSP` present, `COOP: same-origin`, `COEP: credentialless`, `CORP: same-origin`, `window.crossOriginIsolated === true`.
  - `/sitemap.xml` & `/sitemap.txt`: `200 OK`, `CORP: cross-origin`, `27` canonical URLs.
- **Playwright Visual & Functional Verification:**
  - Zero CSP console violations (`cspErrors: []`) on `/pricing/` and `/studio/`.
  - `0 px` horizontal overflow at `1440×900` and `390×844` mobile.
  - Pricing Monthly ↔ Annual toggle verified (`$2.99 → $2.25`, `$5.99 → $4.58`).
  - Studio sidebar daily quota meter rendered visibly for Guest Mode (`v8.3 Studio`, `30 min/day free`, `0 / 30 min today`, `Resets 06:00 AM BST (00:00 UTC)`).
  - **Issue Caught & Fixed During Preview QA:** Preview caught an unhandled `TypeError: Failed to fetch` promise rejection inside `trackProductEvent()` when the v8.3 preview page called the still-unpromoted v8.2 live Worker with the new `X-Bayan-Requested-With` CORS header; patched `accountClient.ts` with `.catch(() => undefined)` so network/rolling-deploy mismatches never surface unhandled page errors.

---

## 3. Build, Static Analysis & Backend Test Checks

- `worker`: `npm run typecheck` (`tsc --noEmit`) — **Exit `0`**.
- `frontend`: `npm run build` (`tsc --noEmit && vite build && generate_seo_pages.mjs && validate_seo.mjs`) — **Exit `0`** (`27` public pages, `27` sitemap URLs, `0` warnings, `0` errors).
- `desktop`: `node --check desktop/main.cjs` & `node --check desktop/preload.cjs` — **Exit `0`**.
- `backend`: `pytest tests/test_core_logic.py tests/test_api_workflow.py -q` — **`12 passed`**, **Exit `0`**.

---

## 4. V8.4.0 Release Candidate Verification Addendum (2026-12-21)

- **Pure-Logic & Security Unit Suite (`v84_unit_security_checks.mts`, Exit `0`):**
  - Per-segment translation completeness validator (`validateSegmentTranslationCompleteness` & `isSingleCueTranslationValid`): **`5/5 passed`** (catches dropped cues, empty text, unchanged Arabic source echoed as Bangla/English, and verifies clean `ar→bn` / `ar→en` completions).
  - Provider circuit-breaker error taxonomy & cooldown classification (`circuitBreaker.ts`): **`8/8 passed`** (`429` rate limits, `503` upstream outages, timeouts, auth errors, client `400` non-trip).
  - Secret hygiene scan across `125` source & built files: **`0` leaks**.
  - Microsoft Store identity & MSIX manifest verification: **`PASS`** (`ShuvoRahmanShuv.BayanStudio`, `8.4.0.0`, `0` `elevate.exe`).
- **Local V8.4.0 Worker Integration Verification (`wrangler dev --local`, Exit `0`):**
  - `GET /v1/health` returned `version: "8.4.0"`.
  - `GET /v1/plans` returned all `5` plan tiers with daily quotas intact.
  - `POST /v1/guest/session` issued a signed HMAC guest token cleanly.
  - `GET /v1/projects` without authentication returned **`401`**.
  - `POST /v1/events` accepted allowlisted `installer_download_clicked` (**`200`**) and rejected non-allowlisted event names (**`400`**).
- **Production Dependency Audit (`npm audit --omit=dev`):** `frontend`, `worker`, `mobile`, `desktop` all returned **`0` production vulnerabilities** (Exit `0`).
- **Python Backend Regression (`pytest tests/test_core_logic.py tests/test_api_workflow.py -q`):** **`12 passed`**, Exit `0`.
- **Cloudflare Pages Preview Security Headers (`https://v8-4-preview.bayan-studio.pages.dev`):** Verified `200 OK`, CSP (`0` console violations), HSTS (`max-age=31536000; includeSubDomains`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, crawler-safe `/` & `/pricing/` (`COOP/COEP: null`), and isolated `/studio/` (`COOP: same-origin`, `COEP: credentialless`, `window.crossOriginIsolated === true`).
- **Live Production Promotion (`2026-12-22`):** Worker `v8.4.0` (`2a994ac3-8275-443b-8571-b286b3157946`) and Cloudflare Pages `8b69833c` (`https://bayan-studio.pages.dev/`) promoted to `100%` production traffic; `GET /v1/health` and `GET /v1/version` verified live returning `version: "8.4.0"`.
