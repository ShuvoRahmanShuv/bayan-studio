# Bayan Studio — Privacy Architecture & Exact Network Data Flow

**Applies To:** Bayan Studio `v8.4.0` (Web, Installable PWA, Windows Desktop Electron `45.8.2` & Microsoft Store MSIX `8.4.0.0`, Signed Android Capacitor App `versionCode 840`) and Cloudflare Worker API `v8.4.0` (`https://bayan-studio-api.bayan-studio.workers.dev`).

This document describes the **verified runtime storage, consent, and network behavior** observed directly in the source code (`frontend/src/engine/`, `worker/src/`, `mobile/android/app/src/main/java/com/bayanstudio/app/`, `desktop/main.cjs`, and `backend/app/`).

---

## 1. What Always Stays Local on Your Device

Across **both** Cloud AI Mode and Desktop Local AI Mode:

- **Original video files (`MP4`, `MOV`, `MKV`, `WebM`):** Never uploaded to Bayan Studio servers, Cloudflare R2 (intentionally disabled), or any third-party AI API. Video frames stay strictly in local browser memory / IndexedDB (`bayan_studio_v4_db`) or local device storage.
- **Burned-in MP4 rendering:** Executed 100% locally via browser WebCodecs (`H.264/AAC` + `mp4-muxer`), AndroidX Media3 `Transformer` + OpenGL ES `BayanSubtitleOverlay` (hardware-accelerated on Android), or local FFmpeg (`h264_qsv` / `libx264` + `libass`) in the optional Python desktop sidecar.
- **Local projects & editing:** Guest users require no account; all caption edits, custom style presets, and media blobs are stored locally on-device unless you explicitly enable optional cloud subtitle sync.

---

## 2. Two Execution Modes & Consent Boundaries

### A. Cloud AI Mode (Default on Web, Mobile Browser & Android App)

Designed so 3–6 GB RAM phones and browsers do not download multi-hundred-megabyte AI models:

1. **Audio-Only Extraction:** Only compact extracted mono audio chunks (`<= 60 s` client target; server hard caps `<= 4 MB` and `<= 95 s` per chunk, `<= 660 s` per job) are sent over HTTPS to the Cloudflare Worker gateway (`POST /v1/transcribe-chunk`). Zero video frames are transmitted.
2. **Explicit Audio Consent:** The client gates Cloud AI transcription behind explicit user audio consent (`bayan_cloud_ai_consent_v1`).
3. **Default Zero-Data-Retention / Non-Training Providers:**
   - **Groq Speech & Translation API (Primary when configured):** Contractually does not train on API audio/text (ZDR toggle in GroqConsole Data Controls).
   - **Cloudflare Workers AI (Automatic ZDR Failover):** Zero Data Retention; audio is discarded immediately after inference and never used for training.
   - **Microsoft Azure AI Speech F0 (Optional Standby):** Real-time REST for `<= 60 s` WAV/OGG when configured.
4. **Opt-In Training-Eligible Free Providers (Disabled by Default):**
   - **Google Gemini Free Tier** (`gemini-3.5-transcribe`, `gemini-3.5-flash-lite`) — Google's Free Tier terms permit review/training outside EEA/UK. Strictly blocked server-side unless the client explicitly sends `allowGeminiFreeTierConsent === true`.
   - **OpenRouter `:free` Models** (`openrouter/free`, `:free` allowlist only) — Text-only translation (never receives audio). Strictly blocked server-side unless the user explicitly opts in or supplies a personal BYOK key.
5. **Optional Session-Only BYOK (Bring Your Own Key):**
   - Personal API keys entered in Studio Settings are kept in browser `window.sessionStorage` (cleared when the tab closes) and sent per-request via `X-Bayan-BYOK-*` HTTPS headers.
   - The Worker holds BYOK headers strictly in transient request memory: they are never stored in D1/KV, never logged, and never echoed in responses, and BYOK requests bypass the shared D1 idempotency cache.

### B. Optional Desktop Local AI Mode (Offline-Capable on `>= 8 GB` PCs)

- Runs OpenAI Whisper (`tiny`, `small`, `large-v3-turbo`) and Opus-MT (`ar→en`) or NLLB-200 (`CC-BY-NC-4.0`, non-commercial) directly on the user's machine via `@huggingface/transformers` (WebGPU/WASM) or the optional local Python `faster-whisper` / CTranslate2 backend (`START_BAYAN_STUDIO.bat`).
- Enabling **Strict Offline Mode** (`env.allowRemoteModels = false` in browser / `BAYAN_OFFLINE_MODE=true` in Python) prevents remote model fetches once weights are cached locally.

---

## 3. Exact Server-Side Storage (`Cloudflare D1` & `KV`)

| Store / Table | Data Stored | Retention & Scope |
| --- | --- | --- |
| `jobs`, `job_owners` (D1) | `job_id`, SHA-256 `session_hash`, `owner_key`, source/target language, duration, chunk count, provider/model names, status | Operational job status & IDOR ownership enforcement; zero raw IPs, zero audio/video bytes. |
| `chunk_cache` (D1) | Short-lived idempotent JSON caption response (`<= 128 KB`) keyed by chunk hash | **15-minute TTL** (pruned automatically) so mobile retries do not burn duplicate free quota; bypassed for BYOK. |
| `daily_usage`, `daily_audio_usage`, `ip_daily_usage`, `QUOTA_KV` | Aggregate daily provider counters, server-signed HMAC guest & account daily allowances (`30 min/day` Guest / `60 min/day` Free Account, `06:00 AM BST` reset), KV circuit-breaker cooldowns (`cb:open:<providerId>`) | Atomic Reserve → Settle/Refund fair-use budget enforcement & failover; zero paid fallback. |
| `users`, `auth_sessions`, `password_reset_tokens` (D1) | **Optional accounts only:** email, display name, PBKDF2-SHA256 (100,000 iterations) password hash, SHA-256 hashed session/reset tokens | Created only if the user chooses to register. Guest Mode needs no account. |
| `user_projects`, `saved_projects`, `user_preferences` (D1) | **Opt-in subtitle-only JSON** (`<= 256 KB`/project: caption text, timestamps, styling JSON) | Synced only when opted in. Never stores video or audio files. |
| `security_audit_logs`, `product_events` (D1) | Non-PII security event counters (`csrf_rejected`, `idor_denied`, `rate_limit_triggered`, etc.) and allowlisted first-party funnel event names (`studio_launch`, `mp4_exported`, `installer_download_clicked`, etc.) + truncated SHA-256 hash | Strictly non-PII allowlist (`worker/src/analytics.ts`, `worker/src/security.ts`). Never records file names, transcripts, audio, emails, or third-party ad trackers. |
| `feedback_submissions` (D1) | User-submitted feedback category, message, optional contact email, page path | Created only when a user submits the `/contact/` feedback form. |
| `billing_subscriptions`, `billing_webhook_events` (D1) | Paddle Billing webhook state (`checkout_live: false`; paid checkout not active) | Schema-ready; zero active paid billing. |

### User Data Controls (Accounts)

- **Export:** Authenticated users can download their full stored JSON export (`GET /v1/auth/export`) from Studio Account Settings.
- **Permanent Deletion:** Authenticated users can permanently delete their account (`DELETE /v1/auth/account`), cascading deletion across `auth_sessions`, `password_reset_tokens`, `user_projects`, `account_usage`, and `billing_subscriptions`.

---

## 4. Exact Outbound Network Destinations

| Destination | Purpose | Trigger | Works Offline? |
| --- | --- | --- | --- |
| `bayan-studio.pages.dev` | Static HTML/JS/CSS/icon PWA shell & public docs | First load & SW update | Yes (`sw.js` caches app shell) |
| `bayan-studio-api.bayan-studio.workers.dev` | Cloud AI audio transcription/translation gateway, optional accounts, opt-in subtitle sync, funnel counters | Cloud AI jobs, optional sign-in/sync, page/funnel events | Not required in Desktop Local Offline Mode |
| `huggingface.co` / `cdn-lfs*.hf.co` | On-demand download of local ONNX/CT2 Whisper, Opus-MT, or NLLB-200 weights | Only when user downloads local models | Yes once cached in `transformers-cache` / `models/` |
| `cdn.jsdelivr.net` | ONNX Runtime Web `.wasm` binaries (browser Local AI) | First browser Local AI run | Cached via browser Cache API |
| `fonts.googleapis.com` / `fonts.gstatic.com` | 7 SIL OFL webfonts (`Newsreader`, `Instrument Sans`, `IBM Plex Mono`, `IBM Plex Sans Arabic`, `Amiri`, `Noto Naskh Arabic`, `Noto Sans Bengali`) | Online page loads | Falls back cleanly to OS fonts offline |
| `github.com/ShuvoRahmanShuv/bayan-studio/releases` | Downloading Windows `.exe` or Android `.apk`/`.aab` installers | Explicit user click only | Never automatic |

---

## 5. Security Controls Verified in Code

- **No committed secrets:** API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, etc.) live exclusively in Cloudflare Workers Encrypted Secrets; Android signing keystores live outside the repository and are excluded via `.gitignore`.
- **HTTP Security Headers (`frontend/public/_headers`):** Calibrated `Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. COOP (`same-origin`) and COEP (`credentialless`) are scoped exclusively to `/studio*` so public pages and sitemaps remain crawler-safe.
- **Worker Response Header Accuracy:** Uses truthful `X-Bayan-Retention: provider-disclosed` alongside per-response `privacy_applied.zero_data_retention`.
- **Signed Guest Tokens, CSRF & Sandboxing:** HMAC-SHA256 server-signed guest tokens, `Origin` + `X-Bayan-Requested-With: BayanStudio` CSRF checks, binary audio magic-byte validation (`415`), Electron `45.8.2` (`sandbox: true`, loopback `Host` guard, `path.sep` traversal guard), Android (`allowBackup="false"`, `usesCleartextTraffic="false"`, scoped `file_paths.xml`, HTTPS allowlist), and Python sidecar loopback `Host` guard.
- **Strict CORS allowlist (`worker/src/index.ts`):** Permits only `https://bayan-studio.pages.dev`, preview subdomains `*.bayan-studio.pages.dev`, Capacitor/Electron localhost origins, and native clients without an `Origin` header.
- **Path-traversal guards:** Both `desktop/main.cjs` and `backend/app/` validate resolved file paths against their root directory before serving files.
- **Zero silent paid fallbacks:** Hard daily/monthly budget ceilings (`DAILY_NEURON_BUDGET`, `GROQ_DAILY_AUDIO_SEC_BUDGET`, `OPENROUTER_DAILY_REQ_BUDGET`, `assertStrictlyFreeOpenRouterModel`) return `HTTP 429` cleanly rather than falling back to billed endpoints.
