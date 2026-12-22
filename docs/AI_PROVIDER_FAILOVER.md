# Bayan Studio — Automatic AI Provider Failover & Circuit Breaker Architecture (V8.4)

## 1. Strict Separation of ASR vs. Translation Routing
Bayan Studio strictly separates Speech Recognition (ASR) from Contextual Subtitle Translation (`worker/src/providers/router.ts`):

| Stage | Authorized Zero-Data-Retention Chain (`Auto`) | Optional Explicit-Consent Chain | Prohibited |
| --- | --- | --- | --- |
| **Speech Recognition (ASR)** | 1. Groq Whisper (`whisper-large-v3-turbo` / `v3`) → 2. Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo` → `@cf/openai/whisper`) → 3. Azure Speech F0 (when configured, `<=60s` WAV/OGG) | 4. Google Gemini 3.5 Transcribe (only with explicit `X-Bayan-Gemini-Consent: true`) | OpenRouter (text-only — NEVER used for ASR); paid/unconsented endpoints |
| **Contextual Translation (MT)** | For Bangla/Urdu/Persian/Turkish: Groq (`qwen/qwen3.8-27b` / `llama-3.3-70b`) → Cloudflare ZDR (`llama-3.3-70b` / `mistral-small-3.1`); for English: Cloudflare ZDR (`llama-4-scout`) → Groq (`gpt-oss-120b`) | Google Gemini Flash-Lite (explicit consent) → OpenRouter verified `:free` models (explicit consent, 45/50 RPD guard) | Silent switch to paid models; target language override |

## 2. Circuit Breaker & Error Taxonomy (`worker/src/providers/circuitBreaker.ts`)
Every upstream error is classified before retrying or failing over:
- `rate_limited` (`HTTP 429`): Parses upstream `Retry-After` header (clamped `15–300 s`, default `60 s`) and opens a KV-backed + isolate cooldown (`cb:open:<providerId>`).
- `quota_exhausted`: Opens cooldown (`180 s`) and routes immediately to the next authorized free provider (never paid fallback).
- `temporary_5xx` / `timeout`: Retries with bounded exponential backoff + jitter (`jitterDelayMs`); opens a `60 s` circuit after `>= 3` consecutive failures.
- `auth_error` (`401`/`403`): Opens a `300 s` shared circuit (personal BYOK auth failures NEVER trip shared provider breakers!).
- `consent_required` / `invalid_request` / `paid_model_blocked`: Non-retryable policy block returned transparently to the user.
- `unsupported_language` (`TARGET_LANGUAGE_MISMATCH`, `BANGLA_DEVANAGARI_CONTAMINATION`): Triggers failover to a provider validated for the user's exact target script without ever altering the requested target language.

## 3. Preservation Guarantees on Failover
1. **Completed stages are never discarded:** If ASR succeeds and translation hits provider exhaustion or partial failure, the ASR transcript and timestamps are returned and persisted in IndexedDB (`status: "partial_translation"`), never lost.
2. **Zero double-charging:** Source audio quota is settled once per completed ASR chunk; targeted missing-translation retries via `/v1/translate-segments` do not re-debit audio minutes.
3. **Full Transparency:** Every `/v1/transcribe-chunk` and `/v1/translate-segments` response returns `diagnostic_id`, actual `provider`, `asr_model`, `translation_provider`, `translation_model`, `fallback_used`, and structured `fallback_events[]` surfaced in Studio without logging media or transcripts.

## 4. Live Production Provider State (Verified `2026-12-22`, Worker `v8.4.0`)
- **Active ZDR Providers:** `groq_speech_api` (primary) and `cloudflare_workers_ai` (automatic ZDR failover).
- **Opt-In Only (Disabled by Default):** `google_gemini_free_consented` and `openrouter_free_text` (text-only).
- **Standby:** `azure_speech_f0` (`standby_unconfigured`).
