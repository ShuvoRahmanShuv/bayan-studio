# Bayan Studio v5.2 — Cloud AI Integration Report

**Date:** 2026-12-09  
**Live Gateway URL:** `https://bayan-studio-api.bayan-studio.workers.dev`  
**Health Endpoint:** `GET https://bayan-studio-api.bayan-studio.workers.dev/v1/health`  
**Operating Cost:** `$0.00 / month` (Cloudflare Workers Free + Workers AI 10,000 Free Neurons/day + Cloudflare KV Free)

---

## 1. Architecture Overview

Bayan Studio v5.2 moves heavy speech recognition and contextual translation off 3 GB–6 GB Android phones onto a lightweight, zero-retention Cloudflare Worker gateway so phones keep local AI RAM at **`0 MB`**:

```text
Android Native Client (MediaExtractor M4A chunks) / Mobile PWA (16 kHz mono WAV chunks)
        │  HTTPS multipart/form-data (audio chunk <= 4 MB, <= 95 s, zero video frames)
        ▼
Cloudflare Worker Gateway (`worker/src/index.ts` -> `bayan-studio-api.bayan-studio.workers.dev`)
        ├── Origin / CORS Validation + Optional Turnstile Verification
        ├── Size (<= 4 MB) & Duration (<= 95 s) Validation
        ├── Per-Session (40 chunks/day) & NAT-Safe Per-IP (60 chunks/hr) Rate Limits (QUOTA_KV)
        ├── Idempotent Job+Chunk Cache (`X-Bayan-Job-Id` + `X-Bayan-Chunk-Index`, 15 min TTL)
        ├── Daily Hard Free-Budget Guard (`9,200 / 10,000` Free Neurons/day -> HTTP 429 before overage)
        │
        ├── Stage 1 — ASR: Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo`
        │     (Optional high-volume boost via server-side `GROQ_API_KEY` -> Groq `whisper-large-v3-turbo`)
        │     Returns original-script transcript + `segments[]` + word-level `words[]` timestamps
        │
        └── Stage 2 — Contextual Translation: `@cf/meta/llama-4-scout-17b-16e-instruct`
              (Automatic fallback: `@cf/meta/m2m100-1.2b` if LLM output fails validation)
              Translates structured JSON cue batches while locking timestamps 1:1 to source ASR
        ▼
Structured JSON Timed Captions -> Mobile / Web Caption Editor
```

---

## 2. Deployed Endpoints & Request Contracts

| Method & Path | Purpose | Key Request Fields / Headers | Response Payload |
|---|---|---|---|
| `GET /v1/health` | Service health, active models, zero-retention policy, and current daily free Neuron usage | None | `{ status, provider, asr_model, translation_model, fallback_translation_model, groq_boost_enabled, turnstile_enabled, zero_data_retention, limits, quota }` |
| `POST /v1/transcribe-chunk` | Transcribe one compressed audio chunk (<= 4 MB, <= 95 s) and translate its cues into the target language | Multipart: `audio` (M4A/WAV/MP3/OGG/WebM), `source_language`, `target_language`, `offset_sec`, `duration_sec`, `chunk_index`, `job_id`, optional `glossary_json`. Headers: `X-Bayan-Session`, `X-Bayan-Job-Id`, `X-Bayan-Chunk-Index` | `{ job_id, chunk_index, status: "completed", cached_idempotent?, provider, asr_model, translation_model, detected_language, duration_sec, segments: [{ start_sec, end_sec, original_text, translated_text, words[] }], quota }` |
| `POST /v1/translate-segments` | Re-translate edited captions or switch target languages without re-uploading audio | JSON: `{ segments, source_language, target_language, glossary }` | `{ status: "completed", translation_model, translations: string[], quota }` |

---

## 3. Security, Quota Protection & Privacy Guarantees

1. **Zero Client-Side Secrets:** All AI bindings (`env.AI`) and optional provider secrets (`GROQ_API_KEY`, `TURNSTILE_SECRET_KEY`) exist exclusively inside Cloudflare Worker runtime configuration. Zero API keys or tokens appear anywhere in `frontend/` bundles, PWA assets, or Android APK assets.
2. **Strict Origin Allowlist:** CORS accepts only `https://bayan-studio.pages.dev`, `https://*.bayan-studio.pages.dev`, `https://localhost` / `capacitor://localhost` (native Android Capacitor shell), and local development ports (`127.0.0.1` / `localhost`).
3. **Hard Free-Tier Budget Enforcement (`$0` Guarantee):**
   - Cloudflare Workers Free hard-caps Workers AI at 10,000 free Neurons/day without billing.
   - `worker/wrangler.toml` enforces an additional protective ceiling (`DAILY_NEURON_BUDGET = "9200"`) tracked in Cloudflare KV (`QUOTA_KV`) with safe isolate fallback. Once reached, the API returns structured `HTTP 429` (`code: "DAILY_QUOTA_EXHAUSTED"`) with `resets_at_utc` (`00:00 UTC`) and tells desktop users they may optionally switch to Local Mode.
4. **Abuse Prevention Without Punishing Shared Mobile Networks:**
   - Per-session quota (`MAX_SESSION_CHUNKS_PER_DAY = 40`, keyed by anonymous `X-Bayan-Session`) protects shared free capacity from single-client loops.
   - NAT-friendly per-IP hourly ceiling (`MAX_IP_CHUNKS_PER_HOUR = 60`) prevents scraping while accommodating shared mobile carrier NAT / campus Wi-Fi users.
   - Optional Cloudflare Turnstile verification (`TURNSTILE_SECRET_KEY`) is wired server-side and can be enabled via `wrangler secret put` with zero code changes if public traffic requires anti-bot screening.
5. **Idempotent Retries:** Re-submitting an identical `(X-Bayan-Job-Id, X-Bayan-Chunk-Index)` after a mobile network drop returns the cached result (`cached_idempotent: true`, 15-minute KV/memory TTL) without burning extra Neurons or duplicating subtitle cues.
6. **Explicit User Consent & Zero Data Retention:**
   - No audio is ever uploaded silently. Both mobile web and Android Studio present a clear Cloud AI disclosure noting that **extracted audio chunks only (never full video frames)** are sent over HTTPS to Cloudflare Workers AI under Zero Data Retention (not stored, not used for model training).
   - Desktop users (`>= 8 GB` RAM) retain full opt-in access to **Local On-Device AI (Offline)** inside Settings -> AI Engine.

---

## 4. Optional High-Volume Free Boost (Groq Speech API)

Cloudflare Workers AI handles ~150–214 free audio minutes/day out of the box with `$0` configuration. If public usage grows, `worker/src/index.ts` already supports routing ASR to Groq's free `whisper-large-v3-turbo` tier (`2,000` requests/day, `7,200` audio seconds/hour, automatic fallback to Workers AI on `429` or timeout) simply by setting a server-side secret:

```bash
cd worker
npx wrangler secret put GROQ_API_KEY
```

No frontend rebuild or APK update is required.

---

## 5. Live Verification Evidence

| Check | Endpoint / Input | Observed Result |
|---|---|---|
| Live Gateway Health | `GET /v1/health` | `HTTP 200`, `status: "ok"`, `asr_model: "@cf/openai/whisper-large-v3-turbo"`, `translation_model: "@cf/meta/llama-4-scout-17b-16e-instruct"`, `zero_data_retention: true` |
| Live Arabic MSA Chunk | `POST /v1/transcribe-chunk` (`ar -> en`, 12 s MP3) | `HTTP 200`, `22` Arabic word timestamps, translated *"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH..."*, `daily_neurons_used: 25 / 9200` (`0.3%`) |
| Idempotent Retry | Identical `X-Bayan-Job-Id` + `X-Bayan-Chunk-Index` | `HTTP 200`, `cached_idempotent: true`, `0` extra Neurons consumed |
| Live Multi-Chunk Mobile Web E2E (`https://bayan-studio.pages.dev/studio/`) | 92 s Arabic lecture MP4 (`4 GB` profile, `384 MB` V8 cap) | Split into 2 chunks (`0–60 s`, `60–92 s`), returned `28` synchronized captions in `48.64 s`, **`0` local model / Hugging Face / ONNX requests**, peak JS heap **`1.41 MB`** |
