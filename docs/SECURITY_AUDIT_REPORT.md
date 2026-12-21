# Bayan Studio v8.3.0 — Comprehensive Security Audit Report

**Audit Date:** December 21, 2026  
**Scope:** Cloudflare Worker API (`worker/src/`), Cloudflare D1 Schema (`worker/migrations/`), Cloudflare Pages & Headers (`frontend/`), Electron Windows Desktop (`desktop/`), Android Capacitor/Media3 App (`mobile/android/`), Local Python FastAPI Sidecar (`backend/`), GitHub Actions CI/CD (`.github/workflows/`), npm dependencies, and Git history.

> **Honest Security Posture Statement:** No internet-connected software is "unhackable" or guaranteed 100% immune to novel attacks. This audit documents every real vulnerability discovered in the v8.2 codebase, what was remediated and verified in v8.3.0, and the explicit residual risks that remain open.

---

## 1. Summary of Discovered Findings (19 Total)

| ID | Severity | Surface | Vulnerability | Status in v8.3.0 |
|---|---|---|---|---|
| **SEC-01** | **Critical** | Worker API (`GET /v1/jobs/:jobId`) | Unauthenticated IDOR: any caller knowing or guessing a `job_id` could fetch job metadata without ownership validation. | **Fixed & Verified** (`job_owners` table + strict `401`/`404` owner check) |
| **SEC-02** | **Critical** | Worker API (`/v1/projects`, `/v1/preferences`, `/v1/transcribe-chunk`) | Spoofable anonymous `X-Bayan-Session`: clients could pass any string (`>=6 chars`) to read/overwrite/delete another guest's synced metadata or mint unlimited daily guest quotas. | **Fixed & Verified** (HMAC-SHA256 server-signed guest tokens + hashed-IP daily ceiling) |
| **SEC-03** | **High** | Worker API (`POST /v1/translate-segments`) | Zero authentication, zero rate limiting, and unbounded JSON body allowed trivial loops draining shared Groq/Cloudflare/OpenRouter quotas. | **Fixed & Verified** (signed guest/auth gate + 30/80 req/hr sliding-window limit + 64 KB body cap) |
| **SEC-04** | **High** | Worker API (`auth/login`, `register`, `password-reset`, `feedback`, `events`, `admin/*`) | Zero brute-force protection or rate limiting enabled credential stuffing, admin key guessing, and D1 write exhaustion. | **Fixed & Verified** (D1 sliding-window rate limits + 15–30 min lockouts + audit log) |
| **SEC-05** | **High** | Worker API (`SameSite=None` cookie mutations) | Cross-Site Request Forgery (CSRF) risk on cookie-authenticated `POST/PUT/PATCH/DELETE` requests lacking custom non-simple header verification. | **Fixed & Verified** (`verifyCsrfProtection` requires allowlisted `Origin` + `X-Bayan-Requested-With: BayanStudio` or `Authorization: Bearer`) |
| **SEC-06** | **High** | Worker API (`POST /v1/transcribe-chunk`) | Upload validation relied on client-supplied `Content-Length` (bypassable via chunked encoding) and MIME headers (allowing disguised HTML/SVG/EXE payloads); raw filenames not sanitized. | **Fixed & Verified** (`readBoundedBytes`, binary magic-byte inspection `415`, `sanitizeAudioFilename`) |
| **SEC-07** | **High** | Android (`BayanMediaPlugin.java`) | `uploadAudioChunk` opened arbitrary `endpointUrl` (SSRF + credential exfiltration risk) and read arbitrary `filePath` readable by the app UID; `shareNativeFile` shared arbitrary paths. | **Fixed & Verified** (HTTPS allowlist `*.bayan-studio.workers.dev`, `setInstanceFollowRedirects(false)`, canonical-path containment, CRLF header sanitization) |
| **SEC-08** | **High** | Android (`AndroidManifest.xml`, `file_paths.xml`) | `android:allowBackup="true"` permitted ADB backup extraction; `file_paths.xml` exposed `.` root of `files/`, `cache/`, and external storage via `FileProvider`. | **Fixed & Verified** (`allowBackup="false"`, `usesCleartextTraffic="false"`, `file_paths.xml` strictly scoped to `Movies/BayanStudio/` & `BayanStudio/`) |
| **SEC-09** | **High** | Electron (`desktop/main.cjs`) | `sandbox: false` disabled Chromium renderer sandboxing; local static server prefix check lacked `path.sep` separator (sibling-dir bypass); no `Host` header DNS-rebinding guard or `will-navigate` lock. | **Fixed & Verified** (`sandbox: true`, `webSecurity: true`, strict `Host` check, `path.sep` containment, `will-navigate` containment, HTTPS-only `openExternal`) |
| **SEC-10** | **High** | Secret Management (Prior Chat History) | Provider keys previously pasted in earlier chat messages (Groq, Gemini, OpenRouter, Azure, Cloudflare API token) must be treated as compromised until rotated in provider consoles & Cloudflare Secrets. | **Open — Owner Action Required** (0 keys found in repo/Git history; rotation runbook in `INCIDENT_RESPONSE.md`) |
| **SEC-11** | **High** | Dependencies (`desktop/package.json`) | `npm audit` reported 3 High + 12 Moderate advisories in `electron` (`GHSA-5rqw-r77c-jp79`, `GHSA-xj5x-m3f3-5x3h`, `GHSA-r5p7-gp4j-qhrx`), `extract-zip`, and `electron-builder` (SemVer major upgrade to Electron 45.8.2 required). | **Documented Residual Risk** (mitigated via `sandbox: true`, locked loopback origin, no remote untrusted pages; scheduled dedicated Electron major upgrade) |
| **SEC-12** | **Medium-High** | Worker API (`auth.ts`) | Session fixation / missing revocation: login did not revoke prior token; password change did not invalidate other active sessions; no `logout-all` endpoint; timing oracle on unknown login email. | **Fixed & Verified** (dummy PBKDF2 hash on unknown email, token rotation on login & password change, global session revocation on password change, `POST /v1/auth/logout-all`) |
| **SEC-13** | **Medium-High** | Worker API (`dailyQuota.ts`) | Legacy quota checked only post-hoc monthly counts and session chunks without concurrency locks or atomic reservation/refund, allowing parallel burst bypass and failed-job overcounting. | **Fixed & Verified** (atomic Reserve → Settle/Refund, concurrency caps `1/2/3`, single-count source audio) |
| **SEC-14** | **Medium** | Cloudflare Pages (`frontend/public/_headers`) | Missing `Content-Security-Policy` and `Strict-Transport-Security` headers. | **Fixed & Verified** (calibrated CSP + HSTS live on `v8-3-preview` with `0` CSP console errors and `crossOriginIsolated === true` on `/studio/`) |
| **SEC-15** | **Medium** | Worker API (`index.ts`) | Hardcoded blanket header `X-Bayan-Retention: zero-data-retention` even when opt-in Gemini/OpenRouter routes were selected. | **Fixed & Verified** (updated to `X-Bayan-Retention: provider-disclosed` + accurate per-response `privacy_applied.zero_data_retention`) |
| **SEC-16** | **Medium** | Python Local Backend (`backend/app/main.py`, `video_exporter.py`) | Wildcard CORS methods/headers (`*`), no `Host` DNS-rebinding check on local FastAPI server, and `export-dir` allowed selecting sensitive OS system directories. | **Fixed & Verified** (loopback `Host` middleware, explicit CORS allowlists, blocked OS system folders; 12/12 pytest pass) |
| **SEC-17** | **Medium** | Dependencies (`mobile/package.json`) | `npm audit` reported 1 High transitive advisory in `tar` inside `@capacitor/cli` build tooling (not bundled into shipped Android APK). | **Documented Residual Risk** (build-host only; pin/upgrade `@capacitor/cli` on next Capacitor minor cycle) |
| **SEC-18** | **Low-Medium** | GitHub Actions (`.github/workflows/deploy-pages.yml`) | Top-level `pages: write` and `id-token: write` granted to the `build` job unnecessarily. | **Fixed** (scoped `build` job to `contents: read`; write scopes restricted solely to `deploy` job) |
| **SEC-19** | **Low** | Frontend Auth Token Storage (`accountClient.ts`) | Bearer token mirrored in `localStorage` alongside `HttpOnly` cookie to support Capacitor WebView & cross-origin `pages.dev → workers.dev` environments where third-party cookies may be blocked by Safari/Brave. | **Documented Architectural Trade-off** (mitigated by strict CSP, zero `innerHTML` with untrusted input, short 14-day TTL, password-change revocation, and `Sign Out All Devices`; moving API to a first-party custom subdomain e.g. `api.bayanstudio.com` will allow pure `HttpOnly; SameSite=Strict` cookies in the future) |

---

## 2. Dependency & Secret Scan Results

- **Secret Scan (Working Tree + Full `git log --all`):** Scanned all tracked/untracked source files and full commit history for `gsk_*`, `sk-or-v1-*`, `cfat_*`, `AIza*`, `AQ.*`, `sk_*`, and PEM private key blocks → **0 matches in working tree, 0 matches in Git history**.
- **Built Bundle Scan (`frontend/dist/`, 42 text/JS/HTML/CSS/JSON/XML files):** **0 leaked secrets**, permanent GSC meta tag verified intact.
- **`npm audit` Summary:**
  - `frontend/`: **0 vulnerabilities** (`0 critical, 0 high, 0 moderate, 0 low`).
  - `worker/`: **0 vulnerabilities** (`0 critical, 0 high, 0 moderate, 0 low`).
  - `mobile/`: **1 High** (`tar`, build-time CLI transitive only; not packaged in APK/AAB).
  - `desktop/`: **3 High, 12 Moderate** (`electron` + `extract-zip` + `electron-builder`; major version jump to Electron 45.8.2 tracked separately to avoid breaking NSIS/MSIX packaging mid-release).

---

## 3. Remaining Residual Risks (Honest Disclosure)

1. **Prior Chat-Exposed Credentials Must Still Be Rotated by Owner:** Until Groq, Gemini, OpenRouter, Azure, and Cloudflare API tokens previously pasted in chat are revoked and re-entered via interactive `wrangler secret put` (never via chat), treat those external secrets as potentially exposed.
2. **Custom Domain Needed for Pure `HttpOnly; SameSite=Strict` Cookies:** While frontend runs on `bayan-studio.pages.dev` and API runs on `bayan-studio-api.bayan-studio.workers.dev`, browsers treat them as cross-site (`pages.dev` and `workers.dev` are on the Public Suffix List), necessitating `SameSite=None` cookies plus `Bearer` fallback. Binding both under one owned custom domain (e.g., `bayanstudio.com` + `api.bayanstudio.com`) eliminates third-party cookie friction and allows removing `localStorage` token mirroring entirely.
3. **Cloudflare Turnstile / Managed Bot Challenge:** `TURNSTILE_SECRET_KEY` support is already implemented in `worker/src/index.ts`, but Turnstile is not yet enabled on production (keep Turnstile sitekey/secret optional until bot volume warrants interactive challenge friction).
4. **Electron Major Upgrade (`electron` 45.x):** Deferred to a dedicated desktop dependency maintenance PR after testing NSIS + Store MSIX compatibility.
5. **Email Delivery for Password Reset & Verification:** Password-reset tokens generate securely in D1, but outbound email delivery awaits custom-domain DNS/SPF/DKIM verification; MFA/TOTP is a roadmap item once email delivery is active.
