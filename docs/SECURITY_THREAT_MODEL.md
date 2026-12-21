# Bayan Studio v8.3.0 — Security Threat Model & Data-Flow Architecture

**Framework Alignment:** OWASP Top 10 (2021/2025), OWASP API Security Top 10 (2023), OWASP ASVS L2, Cloudflare Security Best Practices, Electron Security Checklist, Android OWASP MASVS.

---

## 1. System Data-Flow & Trust Boundaries

```text
[User Device: Browser / PWA / Windows Electron / Android Media3]
  |-- Original Video (MP4/MOV/MKV/WebM) ------------> STAYS 100% LOCAL (NEVER UPLOADED)
  |-- Local MP4 Burn-In (WebCodecs / Media3 / FFmpeg) -> STAYS 100% LOCAL
  |-- Optional Local AI (Whisper + NLLB on Desktop) ---> STAYS 100% LOCAL
  |
  |=== TRUST BOUNDARY 1: HTTPS + Strict Origin Allowlist + CSRF Header + Signed Guest / Bearer Auth ===|
  v
[Cloudflare Pages: bayan-studio.pages.dev]
  |-- Static HTML/JS/CSS + 27 SEO pages
  |-- Security Headers: CSP, HSTS, X-Frame-Options: DENY, XCTO: nosniff, Referrer-Policy
  |-- Scoped COOP/COEP strictly on /studio* (preserves SharedArrayBuffer & crawler sitemap reads)
  |
  |=== TRUST BOUNDARY 2: Cloudflare Worker API Gateway (bayan-studio-api.bayan-studio.workers.dev) ===|
  v
[Cloudflare Worker v8.3.0]
  |-- Auth & Sessions: PBKDF2-SHA256 (100k) + SHA-256 hashed 32-byte tokens + HttpOnly Cookie
  |-- Guest Identity: Server-signed HMAC-SHA256 guest token (bayan_guest cookie / X-Bayan-Guest-Token)
  |-- Input Guards: Streaming byte limits, binary audio magic-byte validation, filename sanitization
  |-- Quota & Abuse: 5-layer daily ledger + concurrency lock + sliding-window rate limits + IP ceiling
  |-- Database: Cloudflare D1 (strictly parameterized SQL; subtitle JSON <=256 KB only; ZERO video/audio)
  |-- Telemetry: security_audit_logs & product_events (ZERO passwords, emails, transcripts, or keys)
  |
  |=== TRUST BOUNDARY 3: Outbound Upstream AI Providers (Server-Only Secrets / Session BYOK) ===|
  v
[Groq Speech & LLM] / [Cloudflare Workers AI ZDR] / [Opt-In Gemini Free] / [Opt-In OpenRouter Free]
  |-- Receives compact <=60s mono audio chunks (<=4 MB) or subtitle text only
  |-- Never receives raw user video or Bayan Studio database records
```

---

## 2. STRIDE Threat Matrix & Implemented Controls

| Threat Category | Attack Scenario | Impact | v8.3.0 Mitigation |
|---|---|---|---|
| **Spoofing (S)** | Forging arbitrary `X-Bayan-Session` strings to hijack another guest's projects or bypass daily quota | High | Replaced client-chosen `X-Bayan-Session` with server-minted **HMAC-SHA256 signed guest tokens** (`bayan_guest` / `X-Bayan-Guest-Token`) + secondary hashed-IP daily ceiling. |
| **Spoofing (S)** | Credential stuffing / brute-force against `/v1/auth/login` or `/v1/admin/*` | High | Sliding-window D1 rate limits + 15–30 min lockouts (`429`) + constant-time dummy PBKDF2 hash on unknown emails (closes timing enumeration). |
| **Tampering (T)** | Mass-assignment (`PATCH /v1/account` injecting `plan_id: "pro"` or `daily_audio_limit_minutes`) | Critical | Explicit field allowlisting in Worker handlers; plan upgrades restricted exclusively to verified Paddle HMAC webhooks or owner D1 admin. |
| **Tampering (T)** | Cross-Site Request Forgery (CSRF) abusing `SameSite=None` session cookies | High | Global `verifyCsrfProtection()` requires allowlisted `Origin` + non-simple `X-Bayan-Requested-With: BayanStudio` (or `Authorization: Bearer`) on all cookie-authenticated mutations. |
| **Tampering (T)** | Forged Paddle webhook replay to grant free Pro subscriptions or credit packs | Critical | HMAC-SHA256 verification (`timingSafeEqualStr`) + 5-minute timestamp replay window + `billing_webhook_events(event_id PRIMARY KEY)` idempotency. |
| **Information Disclosure (I)** | Unauthenticated IDOR on `GET /v1/jobs/:jobId` or cross-user project read | Critical | Added `job_owners(job_id, owner_key)` verification returning `404` on mismatch; every `/v1/account/projects/*` query filters by authenticated `user_id`. |
| **Information Disclosure (I)** | Android ADB backup or FileProvider exposing internal SQLite / cache files | High | Set `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, scoped `file_paths.xml` strictly to `Movies/BayanStudio/`, and enforced canonical-path containment in `BayanMediaPlugin.java`. |
| **Information Disclosure (I)** | Leaked API keys in frontend JS bundles, APK assets, or Git history | Critical | Server-only Cloudflare Worker Secrets; automated dist & git-history regex scanner verified **0** committed/bundled keys. |
| **Denial of Service (D)** | Looping `/v1/translate-segments`, parallel chunk bursts, chunked-encoding memory bombs | High | Added auth/signed-guest gate + hourly rate limits on `/v1/translate-segments`, streaming bounded body reader (`readBoundedBytes`), concurrency locks (`1/2/3`), and global provider budgets. |
| **Elevation of Privilege (E)** | Malicious polyglot/HTML/EXE uploaded disguised as `audio/wav`, or SSRF via Android `uploadAudioChunk` | High | Server-side binary magic-byte inspection (`RIFF..WAVE`, `ftyp`, `ID3`/MPEG, `OggS`, `fLaC`, EBML) rejects disguised files (`415`); Android plugin strictly allowlists `https://*.bayan-studio.workers.dev` and disables redirects. |
| **Elevation of Privilege (E)** | Electron renderer escape, DNS rebinding against local loopback servers, or writing exports into `C:\Windows` | High | Enabled `sandbox: true` and `will-navigate` containment in `desktop/main.cjs`; enforced strict `Host` header check on Electron & FastAPI loopback servers; blocked OS system folders in `video_exporter.py`. |

---

## 3. Data Lifecycle & Retention Summary

| Data Category | Storage Location | Retention Period | User Deletion Control |
|---|---|---|---|
| **Original Video File** | User's local device only | Controlled solely by user | Delete locally anytime |
| **Burned-In MP4 Export** | User's local Downloads / `Movies/BayanStudio` | Controlled solely by user | Delete locally anytime |
| **Extracted Audio Chunks (`<=60s`)** | Transient Worker RAM → selected AI provider | Never stored in Bayan Studio D1/KV; provider policy applies (CF ZDR; Groq non-training API; opt-in Gemini/OpenRouter) | Not persisted by Bayan Studio |
| **Chunk Idempotency Cache** | Cloudflare D1 `chunk_cache` | Auto-swept after **15 minutes** | Automatic expiry |
| **Saved Projects & Subtitles** | Local IndexedDB default; optional D1 `user_projects` only when signed in & sync enabled (`<=256 KB`) | Until user deletes project or deletes account | Per-project Delete + Account JSON Export + Full Account Deletion |
| **Auth Sessions & Accounts** | Cloudflare D1 (`PBKDF2-SHA256` hash + `SHA-256(token)`) | 14-day session TTL; revoked on logout, password change, or `logout-all` | Self-service `Sign Out All Devices` & `Delete Account Permanently` |
| **Security & Analytics Telemetry** | Cloudflare D1 (`security_audit_logs`, `product_events`) | Aggregate counters & hashed actor/IP only (zero PII, zero transcripts) | Admin-only aggregate visibility |

---

## 4. V8.4.0 Cross-Platform Packaging & Update-Channel Security Controls

| Surface | Threat Scenario | V8.4.0 Mitigation |
|---|---|---|
| **Microsoft Store MSIX (`8.4.0.0`)** | Bundling unsigned elevation helpers (`elevate.exe`) or triggering unapproved self-updaters inside a Store-managed package (violating Microsoft Store Policy 10.2.2) | Automated MSIX post-build verification asserts `elevate.exe` count is `0`, package is unsigned for Partner Center Store signing, identity matches `ShuvoRahmanShuv.BayanStudio`, and `updateChecker.ts` disables in-app installer downloads inside MSIX (directing Store users to Microsoft Store updates). |
| **Version & Installer Metadata (`/version.json`)** | Serving stale/unverified installer links or spoofed checksums | Single-source `version.json` separates `latestBuildVersion` (`8.4.0`) from `latestApprovedVersion` (`8.3.0`) until owner approval, and publishes full SHA-256 digests with 1-click copy alongside `SHA256SUMS.txt`. |
| **PWA Service Worker (`sw.js`)** | Force-reloading an active Studio tab mid-transcription or mid-MP4 export | `sw.js` only calls `skipWaiting()` on first install or explicit user-confirmed `SKIP_WAITING` action from the non-disruptive `#studio-update-banner`. |
| **Worker Failover & Diagnostics** | Leaking raw API keys, auth headers, or user audio/transcripts in `FallbackEvent` or `diagnostic_id` logs | `circuitBreaker.ts` and `router.ts` record only structured provider IDs, HTTP status codes, error category enums, and opaque `diagnostic_id` UUIDs. |
