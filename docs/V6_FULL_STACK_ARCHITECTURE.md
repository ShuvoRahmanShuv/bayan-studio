# Bayan Studio v6 — Full-Stack Public Platform Architecture

**Date:** 2026-12-09  
**Version:** `6.0.0`  
**Public Frontend:** `https://bayan-studio.pages.dev/` (Marketing Homepage) & `https://bayan-studio.pages.dev/studio/` (Dedicated Studio Workspace)  
**Public Backend API:** `https://bayan-studio-api.bayan-studio.workers.dev`  
**Source & Binary Releases:** `https://github.com/ShuvoRahmanShuv/bayan-studio`  
**Operating Cost:** **`$0.00 / month`** (zero credit card, zero personal laptop dependency)

---

## 1. End-to-End System Topology

```text
                                 ┌──────────────────────────────────────────┐
                                 │        GitHub (ShuvoRahmanShuv)          │
                                 │  • Source code & CI                      │
                                 │  • Releases: BayanStudio-Setup.exe       │
                                 │              BayanStudio-Android.apk/aab │
                                 │              SHA256SUMS.txt              │
                                 └───────────────────┬──────────────────────┘
                                                     │ deploy / release
                                                     ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           CLIENT DISTRIBUTIONS (All v6.0.0)                            │
├───────────────────────┬───────────────────────────────┬────────────────────────────────┤
│ Web / Installable PWA │ Android App (APK / AAB)       │ Windows Desktop (.exe NSIS)    │
│ • Cloudflare Pages    │ • Capacitor + RouteProcessor  │ • Electron 35 + COOP/COEP      │
│ • Zero-RAM Cloud AI   │ • BayanMediaPlugin (Java)     │ • Fast Cloud AI OR 100% Local  │
│ • WebCodecs H.264 MP4 │ • MediaExtractor -> M4A       │   Offline Whisper / NLLB       │
│ • Shell Cache v6.0    │ • AndroidX Media3 1.5.1 MP4   │ • Auto Local Turbo Sidecar     │
│                       │ • HarfBuzz RTL StaticLayout   │ • WebCodecs / Intel QSV Export │
└───────────┬───────────┴───────────────┬───────────────┴───────────────┬────────────────┘
            │  HTTPS audio chunks ONLY (<= 60 s, <= 4 MB; 0 bytes of video uploaded)
            └───────────────────────────┼───────────────────────────────┘
                                        ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│           Cloudflare Workers Free (`bayan-studio-api.bayan-studio.workers.dev`)        │
│  • Strict Origin/CORS Guard + Optional Turnstile Anti-Abuse (`TURNSTILE_SECRET_KEY`)   │
│  • Request Size (<= 4 MB), Chunk Duration (<= 95 s) & Job Duration (<= 660 s) Guards   │
│  • Modular Multi-Provider AI Router (`worker/src/providers/router.ts`)                 │
│                                                                                        │
│  ┌─────────────────────────────┐      ┌──────────────────────────────────────────────┐ │
│  │ Cloudflare D1 Free (`DB`)   │      │ Modular Hosted AI Providers (Zero Billing)   │ │
│  │ `bayan-studio-db` (APAC)    │      │ 1. Groq Speech API (optional `GROQ_API_KEY`) │ │
│  │ • `jobs` (lifecycle status) │      │    `whisper-large-v3-turbo` / `v3` + Llama   │ │
│  │ • `chunk_cache` (15m idem.) │      │ 2. Cloudflare Workers AI (LIVE DEFAULT ZDR)  │ │
│  │ • `daily_usage` (quotas)    │      │    `@cf/openai/whisper-large-v3-turbo`       │ │
│  │ • `session_usage` (fairness)│      │    `@cf/meta/llama-4-scout-17b-16e-instruct` │ │
│  │ • `saved_projects` (JSON)   │      │    `@cf/meta/m2m100-1.2b` (auto fallback)    │ │
│  │ • `user_preferences`        │      │ 3. Google Gemini Free (STRICT OPT-IN TEXT)   │ │
│  └─────────────────────────────┘      └──────────────────────────────────────────────┘ │
│  • Cloudflare KV Free (`QUOTA_KV`) -> hourly IP burst counter cache                    │
│  • Cloudflare R2 -> INTENTIONALLY DISABLED (requires payment method; videos stay local)│
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Production API Surface (`worker/src/index.ts`)

| Endpoint | Method | Backing Layer | Purpose |
|---|---|---|---|
| `/` or `/v1/health` | `GET`, `HEAD` | Worker + D1 + KV | Live version (`6.0.0`), user-friendly status, active providers, D1 connection state, daily free quota remaining, and ZDR privacy statement |
| `/v1/providers` | `GET` | Worker AI Router | Full provider capability matrix (`asr`, `direct_speech_to_english`, `contextual_text_translation`, `word_timestamps`), privacy policies, upload caps, and cooldown states |
| `/v1/stats` | `GET` | Cloudflare D1 | Non-PII public daily aggregate stats (`providers_today`, `audio_minutes`, `avg_latency_ms`, `total_jobs_recorded`, `total_saved_projects`) |
| `/v1/jobs/:jobId` | `GET` | Cloudflare D1 | Live job progress, completed chunks, provider/model used, fallback indicator, and status |
| `/v1/transcribe-chunk` | `POST` | AI Router + D1 + KV | Accepts `<= 4 MB` / `<= 95 s` audio chunk, checks D1 cross-isolate idempotency, enforces session/IP/daily budgets, runs routed ASR + timestamp-locked contextual translation, persists job & usage metrics |
| `/v1/translate-segments` | `POST` | AI Router + D1 | Re-translates edited captions or switches target languages without re-uploading audio |
| `/v1/projects`, `/v1/projects/:id` | `GET`, `PUT`, `DELETE` | Cloudflare D1 | Optional lightweight subtitle & style JSON sync (<= 256 KB per project, <= 20 projects per anonymous session; zero video storage) |
| `/v1/preferences` | `GET`, `PUT` | Cloudflare D1 | Anonymous session preferences (`preferred_target_lang`, `preferred_caption_mode`, `theme`) |

---

## 3. Database Schema (`worker/migrations/0001_v6_init.sql`)

Provisioned on **Cloudflare D1 Free** (`bayan-studio-db`, APAC region, 5 GB account storage / 500 MB per DB / 5M reads/day / 100k writes/day, zero auto-pause, zero billing card):

- **`jobs`**: Tracks every public transcription job by `job_id` and SHA-256 hashed `session_hash` (never raw IP or PII).
- **`chunk_cache`**: Stores short-lived (15-minute TTL) idempotent JSON caption outputs (`<= 128 KB`) across Cloudflare edge isolates so mobile network retries never burn duplicate AI quota; expired rows are pruned automatically.
- **`daily_usage`**: Tracks per-day, per-provider `request_count`, `audio_seconds`, `neurons_estimated`, `error_count`, and `total_latency_ms` for hard free-budget protection.
- **`session_usage`**: Tracks anonymous per-session daily chunk & audio-second counts for fair public sharing.
- **`saved_projects`**: Stores optional subtitle + style JSON metadata only (never binary video or audio).
- **`user_preferences`**: Persists lightweight anonymous UI preferences.

---

## 4. Why Cloudflare R2 Is Disabled & Videos Stay On-Device

1. Cloudflare R2 requires a valid payment method on file to activate and charges overages beyond its monthly free allowance.
2. Keeping user video files 100% on the user's phone or computer—extracting only compact mono audio chunks locally and burning translated subtitles locally via AndroidX Media3 Transformer, WebCodecs H.264, or Windows desktop FFmpeg/QSV—eliminates all server video bandwidth, eliminates R2 billing risk, and provides vastly stronger user privacy.
