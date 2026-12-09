# Bayan Studio v6.1 — Azure AI Speech F0, Gemini 3.5 Transcribe & OpenRouter Free Evaluation Report

**Report Date:** 2026-12-09  
**Verification Scope:** Official API specifications, architectural integration inside Cloudflare Workers (`worker/src/providers/`), live TypeScript compilation + Worker deployment (`v6.1.0`), and exact testing boundary disclosures.

---

## 1. Microsoft Azure AI Speech F0 — Architectural & Streaming Reality Check

### Verified Free Tier Capabilities & Hard Constraints
- **Monthly Recurring Free Quota (F0 SKU):**
  - **5 audio hours/month (`18,000 s`)** real-time Speech-to-Text (shared across Standard + Custom STT).
  - **5 audio hours/month (`18,000 s`)** real-time Speech Translation (available ONLY through the WebSocket Speech SDK, **NOT** the short-audio REST endpoint).
- **Critical Limitation — NO Batch Transcription in F0:** Azure's asynchronous Batch Transcription API requires the paid **S0** tier. Attempting to call Batch Transcription on an F0 key returns an authorization/SKU error. Never upgrade the Azure resource from F0 to S0.
- **How Bayan Studio Streams Uploaded Video Audio on F0 Without Paid Batch APIs:**
  - Bayan Studio's frontend (`frontend/src/engine/cloudAiClient.ts`) and Android native bridge already slice uploaded videos into **`<= 60 s` 16 kHz mono 16-bit PCM WAV chunks (`~1.92 MB` each)** — the exact format accepted by Azure's **real-time short-audio REST endpoint**:
    `POST https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language={locale}&format=detailed`
  - Passing `format=detailed` returns `NBest[0].Words[]` with exact `Offset` and `Duration` in `100 ns` ticks (divided by `10,000,000` in `worker/src/providers/azureSpeech.ts` to produce millisecond-accurate karaoke word timestamps!).
  - Supports native Arabic dialect locales (`ar-SA`, `ar-EG`, `ar-AE`, `ar-LB`, `ar-MA`), Bengali (`bn-BD`), Urdu (`ur-PK`), Persian (`fa-IR`), Turkish (`tr-TR`), Hindi (`hi-IN`), and English (`en-US`).
  - **Caveat for Native Android M4A Uploads:** Because Azure short-audio REST accepts only PCM WAV or OGG/Opus (not raw AAC/M4A), `isAzureSpeechEligible()` checks MIME/extension and cleanly skips Azure on M4A payloads so Android uploads never fail — automatically staying on Groq or Cloudflare Workers AI!
- **Account Billing Caveat (Strict `$0` Policy):** Standard Azure account creation requires a credit card for identity verification (even when creating an F0-only resource). Eligible university students can activate **Azure for Students** without a credit card.
- **Monthly Quota Guardrail:** `worker/src/db.ts` sums `SUM(audio_seconds)` across the active `YYYY-MM%` UTC month in Cloudflare D1 (`daily_usage`), hard-stopping shared Azure F0 routing at **`16,500 s/month` (`4.58 hrs`)** — preserving a 25-minute safety margin below F0's 5-hour cap.
- **Live Test Status:** Adapter compiled (`tsc --noEmit` exit `0`) and deployed live in Worker `v6.1.0`; live Azure F0 audio transcription test is **pending** an authorized `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` (not configured in local env; zero numbers fabricated).

---

## 2. Google Gemini 3.5 Transcribe & `gemini-3.5-flash-lite` — Capabilities & Privacy Gate

### Verified Official Model Capabilities
- **`gemini-3.5-transcribe`:**
  - Dedicated multilingual ASR model covering **85+ languages** (including Arabic, Bengali, Urdu, Persian, Turkish, Hindi, and English) with mid-session code-switching support.
  - Supports **word-level timestamps**, **speaker diarization**, and **custom vocabulary biasing** on pre-recorded unary audio (up to `30 min` with diarization/word timestamps; up to `60 min` standard).
- **`gemini-3.5-flash-lite`:**
  - Fast, low-latency text/multimodal model well suited for **contextual subtitle translation and scholarly glossary enforcement**, with automatic fallback to `gemini-2.5-flash-lite` inside `worker/src/providers/gemini.ts`.
- **Free Tier Quotas:** Project-specific RPM/TPM/RPD limits are displayed dynamically in the Google AI Studio Rate Limit Dashboard and reset at midnight Pacific Time.

### Mandatory Privacy Guardrail (Enforced in Both Frontend & Worker)
- **Google Gemini API Free Tier Terms:** Outside the EEA/UK/Switzerland, Google's Free Tier terms permit Google to **review submitted prompts/audio and use them to improve Google products and models**.
- **Enforcement in Bayan Studio v6.1:**
  1. `getGeminiHealth()` reports `live_active: false`, `status: "opt_in_only"`, `zero_data_retention: false`, `trains_on_free_tier_data: true`, and `requires_training_consent: true`.
  2. `isGeminiConsentedEligible()` refuses to execute BOTH `runGeminiConsentedTranscribe()` AND `runGeminiConsentedTextTranslation()` unless **`allowConsent === true`** is explicitly supplied (`X-Bayan-Gemini-Consent: true`).
  3. The Settings BYOK consent checkbox (`#byok-gemini-consent`) is **unchecked by default** and displays an explicit warning about Google Free Tier data usage. Private user videos are NEVER silently sent to Gemini Free Tier.
- **Live Test Status:** Compiled and deployed in Worker `v6.1.0`; live Gemini API benchmark awaits an authorized `GEMINI_API_KEY` (explicitly tested only on non-sensitive synthetic fixtures).

---

## 3. OpenRouter Free Models — Text-Only Contextual Translation Guardrails

### Verified Free Tier Limits & Scope
- **Text-Only Policy:** OpenRouter `:free` models (`nvidia/nemotron-3-nano-30b-a3b:free` -> `openrouter/free`) are strictly text LLMs. `getOpenRouterHealth()` enforces `capabilities.asr = false` — audio bytes are **never** sent to OpenRouter.
- **Unfunded `$0` Free Rate Limits:**
  - **50 requests/day** (resets `00:00 UTC`) across all `:free` models combined.
  - **20 requests/minute** burst limit.
  - *(Note: OpenRouter's higher `1,000 RPD` tier requires purchasing at least `$10` lifetime credit — explicitly excluded under our strict `$0` rule.)*
- **Protective Router Limits (`worker/src/providers/openrouter.ts`):**
  - Hard-guarded in Cloudflare D1 at **`45 RPD`** (`OPENROUTER_DAILY_REQ_BUDGET = "45"`) and **`18 RPM`** in-memory sliding window.
  - Batches up to 20 subtitle cues per request so a 5-minute video consumes only `3–4` requests (preserving daily budget).
  - Strictly opt-in (`X-Bayan-OpenRouter-Consent: true` or user BYOK) because third-party community endpoints serving `:free` models may log prompts.
- **Live Test Status:** Compiled and deployed in Worker `v6.1.0`; live Bengali/Arabic translation benchmark awaits an authorized `OPENROUTER_API_KEY`.

---

## 4. Live API Hygiene & BYOK Verification (Executed Against Production Worker v6.1.0)

After deploying Worker `v6.1.0`, the following production checks are verified in our verification step (see final status report for exact live HTTP results):
1. `GET /v1/health` reports `version: "6.1.0"`, `byok_supported: true`, `byok_keys_persisted_on_server: false`, and all 5 providers with exact quota budgets.
2. `GET /v1/providers` reports all 5 providers, BYOK header list, Category B experimental trial disclosures (Deepgram `$200`, AssemblyAI `$50`), and explicit exclusions (DeepL Free, HF ZeroGPU, NVIDIA NIM, `@cf/deepgram/nova-3` non-English).
3. Sending a synthetic invalid BYOK header (`X-Bayan-BYOK-Groq: gsk_invalid_probe_000`) to `POST /v1/translate-segments` verifies clean `401 BYOK_AUTH_FAILED` rejection without echoing the key string, without touching shared D1 usage counters, and without storing the key.
