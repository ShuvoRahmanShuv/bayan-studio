# Bayan Studio v6 — Security & Privacy Audit

**Date:** 2026-12-09  
**Audit Scope:** Public Frontend (`frontend/`), Cloudflare Worker API (`worker/`), Cloudflare D1 Schema (`worker/migrations/`), Android Native App (`mobile/`), Windows Desktop App (`desktop/`), and Git Repository History

---

## 1. Secret & Credential Hygiene Audit

| Control | Implementation | Verification |
|---|---|---|
| **Zero API Keys in Client Bundles** | All provider bindings (`env.AI`, `env.DB`, `env.QUOTA_KV`) and optional third-party keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `TURNSTILE_SECRET_KEY`) reside strictly inside Cloudflare Worker runtime secrets. | Verified via automated secret regex scan (`0` hits across source, docs, and `frontend/dist` bundles). |
| **Signing Key Isolation** | Android release keystore and password file live strictly outside the Git repository and are excluded by `.gitignore` (`*.jks`, `*.keystore`, `keystore.properties`, `.env*`). | Verified via `git status` and `.gitignore` audit. |
| **Git Account Isolation** | Repository uses repo-local Git identity (`ShuvoRahmanShuv`) without modifying global Git config or host SSH keys. | Verified via `git config --local --list`. |

---

## 2. Network, Origin & Abuse Protections (`worker/src/index.ts`)

1. **Strict CORS Origin Allowlist:** Only `https://bayan-studio.pages.dev`, preview subdomains `https://*.bayan-studio.pages.dev`, native Capacitor origins (`https://localhost`, `capacitor://localhost`, `ionic://localhost`), and local desktop loopback ports (`127.0.0.1` / `localhost`) are permitted. Unauthorized origins receive `HTTP 403 FORBIDDEN_ORIGIN`.
2. **Input & Payload Bounds:**
   - Audio chunk hard cap: `<= 4 MB` (`HTTP 413 PAYLOAD_TOO_LARGE`, checked before body parsing via `Content-Length` AND after parsing via `audioBytes.byteLength`).
   - Single chunk duration cap: `<= 95 s` (`HTTP 400 DURATION_TOO_LONG`).
   - Total job duration cap on shared free cloud: `<= 660 s` / 11 min (`HTTP 400 JOB_DURATION_EXCEEDED`).
   - Optional D1 subtitle metadata sync cap: `<= 256 KB` JSON, max `20` projects per anonymous session (`HTTP 400 SYNC_REJECTED`).
3. **Fairness & Anti-Abuse:**
   - Anonymous session IDs and client IPs are SHA-256 hashed (`sha256Short`) before persistence in D1 or KV — **raw client IP addresses are never written to Cloudflare D1**.
   - Per-session daily ceiling: `40` chunks/day (`HTTP 429 SESSION_QUOTA_EXHAUSTED` + `Retry-After`).
   - Shared-NAT-friendly hourly burst limit: `60` chunks/hour per hashed IP (`HTTP 429 RATE_LIMITED`).
   - Optional Cloudflare Turnstile verification (`CF-Turnstile-Token`) is pre-wired server-side and can be toggled on via `TURNSTILE_SECRET_KEY` without code changes if bot traffic appears.
4. **No Server-Side Video Storage:** Cloudflare R2 is intentionally disabled and `worker/src/index.ts` never persists uploaded audio bytes (even `chunk_cache` stores only text JSON captions with a 15-minute TTL and automatic expiry cleanup).

---

## 3. Transparent Data Flow & Consent Matrix

Bayan Studio v6 strictly distinguishes **on-device local processing** from **cloud-assisted processing** and never claims on-device privacy for cloud requests:

| Execution Mode | Original Video File | Extracted Audio Chunks | Subtitle Text | Model Training / Retention | Consent Gate |
|---|---|---|---|---|---|
| **Mobile / Web Default (Cloud AI — Cloudflare Workers AI)** | **Stays 100% on device** (0 bytes uploaded) | Sent over HTTPS (`<= 60 s` mono chunks) to `bayan-studio-api` -> Cloudflare Workers AI | Returned as JSON; optional lightweight D1 subtitle metadata sync (`<= 256 KB`) | **Zero Data Retention**; audio discarded immediately, **never** used for training | Explicit Cloud AI Privacy Consent checkbox required before first upload |
| **Optional Groq Speech Boost (when `GROQ_API_KEY` set)** | **Stays 100% on device** | Sent over HTTPS (`<= 24 MB` chunks) to Groq Speech API | Returned as JSON | Groq contractually does **not** train on API inputs (enable ZDR toggle in GroqConsole Data Controls) | Explicit Cloud AI Privacy Consent checkbox |
| **Optional Google Gemini Free Tier (Opt-In Text Only)** | **Stays 100% on device** | **NEVER sent to Gemini Free Tier** | Sent ONLY if user explicitly sets `allow_gemini_free_tier_consent: true` | **May be reviewed & used by Google to improve products outside EEA/UK** | Disabled by default; separate explicit training-data consent required |
| **Desktop Local Mode (Windows / >= 8 GB PC)** | **Stays 100% on device** | **Stays 100% on device** | **Stays 100% on device** | 100% private offline inference (`Strict Offline Lock` supported) | None required (zero external network traffic) |
