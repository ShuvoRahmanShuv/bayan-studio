# Bayan Studio v6 — Modular AI Routing Engine Specification

**Date:** 2026-12-09  
**Source Modules:** `worker/src/providers/types.ts`, `worker/src/providers/groq.ts`, `worker/src/providers/cloudflareAi.ts`, `worker/src/providers/gemini.ts`, `worker/src/providers/router.ts`

---

## 1. Unified Provider Interface Design

No single AI vendor is hardcoded across Bayan Studio v6. All hosted speech and translation operations flow through shared TypeScript contracts in `worker/src/providers/types.ts`:

- **Speech Recognition (`AsrRequest -> AsrResult`):** Returns `provider`, `model`, `detectedLanguage`, `durationSec`, `segments[]` (with word-level `words[]` timestamps), `latencyMs`, `estNeurons`, and observed `rateLimitRemaining`.
- **Direct Speech-to-English Translation (`SpeechTranslateRequest -> AsrResult`):** Explicitly restricted to models verified to support `/audio/translations` (Groq `whisper-large-v3`, **never** `whisper-large-v3-turbo`).
- **Contextual Text Translation (`TextTranslateRequest -> TextTranslateResult`):** Translates batched JSON subtitle cues (`[{ id, text }]`) with surrounding sentence context, dialect guidance, and custom scholarly glossary terms while keeping source ASR timestamps locked 1:1.
- **Provider Health Snapshot (`ProviderHealthSnapshot`):** Exposes live `configured`, `live_active`, `status` (`ready` / `standby_unconfigured` / `cooldown` / `quota_exhausted` / `opt_in_only`), capabilities, privacy guarantees, upload caps, and cooldown timestamps via `GET /v1/providers`.

---

## 2. Routing Decision Logic (`worker/src/providers/router.ts`)

### A. Speech Recognition (ASR) Route Selection

1. **Pre-Flight Evaluation:** Before invoking any upstream provider, the router checks:
   - Cross-isolate D1 `chunk_cache` idempotency (`(job_id, chunk_index, source_lang, target_lang)`) — returns immediately with `cached_idempotent: true` and `0` AI calls on retry.
   - Session daily fairness cap (`<= 40` chunks/day), NAT-safe hourly burst limit (`<= 60` chunks/hr), chunk byte limit (`<= 4 MB`), chunk duration limit (`<= 95 s`), and max job duration (`<= 660 s` / 11 min).
2. **Route 1 — Groq Speech API (Primary Candidate when `GROQ_API_KEY` is configured):**
   - Eligible when `GROQ_API_KEY` is set, chunk `<= 24 MB`, daily Groq audio seconds `< 26,000` (safety margin under Groq's 28,800 free audio sec/day), and not in `retry-after` / `x-ratelimit-remaining-requests: 0` cooldown.
   - Invokes `whisper-large-v3-turbo` (`verbose_json`, word + segment timestamps).
   - Reads `x-ratelimit-remaining-requests` and `retry-after` response headers to set accurate per-provider cooldowns on `429`.
3. **Route 2 — Cloudflare Workers AI (Live Active Default & Automatic Failover):**
   - Eligible when `daily_neurons_used < 9,200` (safety margin under Cloudflare's 10,000 Free Neurons/day hard cap) and not in cooldown.
   - Invokes `@cf/openai/whisper-large-v3-turbo` (1 automatic retry after 500 ms jitter on transient error); falls back to `@cf/openai/whisper` on non-quota model errors.
   - Enforces Zero Data Retention with zero model training.
4. **Hard Free-Quota Exhaustion (Zero Paid Fallback):**
   - If no free provider has capacity, returns `HTTP 429` with `user_status: "daily_free_capacity_exhausted"`, `Retry-After` seconds until `00:00 UTC`, and prompts desktop users that **Local Desktop Fallback** remains available offline.

### B. Contextual Subtitle Translation Route Selection

1. **Same-Language Passthrough:** When `source == target` or `target == "none"`, skips MT entirely (`0` Neurons).
2. **Cloudflare Neuron Conservation (> 80% daily budget):** If Cloudflare Workers AI has exceeded 80% of its daily free Neuron budget AND `GROQ_API_KEY` is configured & healthy, routes contextual text translation to Groq `llama-3.3-70b-versatile` first to preserve Cloudflare Neurons for ASR.
3. **Primary Zero-Data-Retention Contextual Translation:** Cloudflare Workers AI `@cf/meta/llama-4-scout-17b-16e-instruct` (handles auto-parsed JSON array responses + numbered-line fallback) with cue-level automatic fallback to `@cf/meta/m2m100-1.2b` for any cue missed in batch parsing.
4. **Secondary Translation Failover:** Groq `llama-3.3-70b-versatile` (if configured) when Cloudflare daily Neuron cap is reached.
5. **Tertiary Opt-In Text-Only Fallback (Google Gemini Free Tier):**
   - Invoked **ONLY** when `GEMINI_API_KEY` is set server-side **AND** the client explicitly passes `allow_gemini_free_tier_consent: true` (or `X-Bayan-Gemini-Consent: true`).
   - Audio is **never** sent to Gemini Free Tier.

---

## 3. Current Live Deployment Provider States (Honest Accounting)

| Provider | Adapter Implemented & Type-Checked? | Configured on Live Worker Today? | Live API Calls Verified? |
|---|:---:|:---:|:---:|
| **Cloudflare Workers AI** (`whisper-large-v3-turbo`, `llama-4-scout`, `m2m100`) | **Yes** | **Yes (Active Default)** | **Yes — Verified Live across 9 languages, 30s, 3-min, concurrent load** |
| **Groq Speech API** (`whisper-large-v3-turbo`, `whisper-large-v3`, `llama-3.3-70b`) | **Yes** | No (`standby_unconfigured` — awaiting optional free `GROQ_API_KEY` secret) | Pending free `GROQ_API_KEY` secret |
| **Google Gemini Free (Opt-In Text Only)** (`gemini-2.5-flash`) | **Yes** | No (`standby_unconfigured` — awaiting optional free `GEMINI_API_KEY` + user opt-in) | Pending free `GEMINI_API_KEY` secret |
| **Local Desktop Engine** (`faster-whisper` + `nllb-200` / ONNX) | **Yes** | **Yes (Windows / Desktop >= 8 GB)** | **Yes — Verified Offline on all 9 languages** |

To activate Groq's additional ~480 free audio minutes/day at any time with zero code or app rebuilds:

```bash
cd worker
npx wrangler secret put GROQ_API_KEY
```
