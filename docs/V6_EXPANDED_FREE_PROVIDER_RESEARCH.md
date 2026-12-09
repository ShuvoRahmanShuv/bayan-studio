# Bayan Studio v6.1 — Expanded Free AI Provider Research & Classification

**Research Date:** 2026-12-09  
**Scope:** Complete evaluation of every legitimate zero-cost speech recognition (ASR) and contextual subtitle translation provider for a publicly accessible, Arabic-first multilingual video captioning studio operating under a strict **$0 recurring cost / zero payment method / zero paid fallback** policy.

---

## 1. Strict Provider Tier Classification (Categories A–F)

To prevent confusing one-time trials or dev-only sandboxes with sustainable public production infrastructure, every evaluated provider is classified strictly into Categories **A–F**:

| Provider / Engine | Category | Cost / Free Quota | Credit Card Required? | Public Production Allowed? | Audio Privacy / Training Policy | Bayan Studio v6.1 Status |
|---|---|---|---|---|---|---|
| **Cloudflare Workers AI** (`@cf/openai/whisper-large-v3-turbo` + `@cf/meta/llama-4-scout-17b-16e-instruct`) | **A — Recurring Free Daily Allocation** | **10,000 Neurons/day** (resets 00:00 UTC); hard-guarded at `9,200/day` (~145 end-to-end translated audio min/day) | **No** (Free Workers plan) | **Yes** | **Zero Data Retention (ZDR)**; audio discarded immediately, never trained on | **LIVE ACTIVE DEFAULT** (measured on 9 languages + 3-min video) |
| **Groq Speech & LLM API** (`whisper-large-v3-turbo`, `whisper-large-v3`, `llama-3.3-70b-versatile`) | **A — Recurring Free Daily Allocation** | **28,800 audio sec/day** (~8 hrs/day), 7,200 sec/hr, 20 RPM, 2,000 RPD, 25 MB max file (org-shared) | **No** | **Yes** (within single-account org limits; no multi-account rotation) | Contractually **no model training** on API payloads; enable **Zero Data Retention** toggle in GroqConsole Data Controls | **IMPLEMENTED PRIMARY CANDIDATE** (adapter + BYOK live; shared `GROQ_API_KEY` secret ready to add) |
| **Microsoft Azure AI Speech F0** (Real-Time STT REST `<=60 s` WAV/OGG) | **A — Recurring Free Monthly Allocation** | **5 audio hours/month** (`18,000 s/mo`) real-time STT + **5 audio hours/month** real-time Speech Translation (SDK only). **NO batch transcription in F0.** Hard-guarded at `16,500 s/mo` (`4.58 hrs`) | **Yes** for standard Azure identity check (**No** via *Azure for Students* for eligible university students) | **Yes** (strictly pinned to F0 SKU; never upgraded to S0) | Microsoft does **not** use Azure AI Speech customer audio to train base models | **IMPLEMENTED TERTIARY MONTHLY ADAPTER** (`worker/src/providers/azureSpeech.ts` + BYOK ready) |
| **Google Gemini 3.5 Transcribe & `gemini-3.5-flash-lite`** (Free Tier via Google AI Studio) | **D — Free Public Tier with Shared Dynamic Capacity & Training Terms** | Dynamic per-project RPM/TPM/RPD shown in Google AI Studio Dashboard (resets midnight PT); up to 30 min unary audio with diarization/word stamps | **No** | Allowed only with explicit user disclosure | **CRITICAL:** Outside EEA/UK, Google Free Tier inputs/outputs **may be reviewed and used to improve Google products** | **IMPLEMENTED STRICT OPT-IN ONLY** (`allowGeminiFreeTierConsent === true` required; disabled by default) |
| **OpenRouter Free Models** (`nvidia/nemotron-3-nano-30b-a3b:free`, `openrouter/free`) | **D — Free Public Model with Limited Shared Capacity** | **50 requests/day** (00:00 UTC reset) & **20 requests/min** on unfunded `$0` accounts (`1,000 RPD` requires `$10` credit — excluded). **Text-only (NO audio ASR).** | **No** | Limited burst / text fallback only | Community `:free` endpoints may log/train on prompts | **IMPLEMENTED OPT-IN TEXT FALLBACK + BYOK** (`worker/src/providers/openrouter.ts`, hard-guarded at `45 RPD / 18 RPM`) |
| **Deepgram Nova-3 (Direct API)** | **B — One-Time Promotional Credit** | **$200 initial free credit** (non-recurring) | **No** upfront | Evaluation / benchmarking only — expires when credit depletes | Standard API retention controls | **EXPERIMENTAL BENCHMARK ONLY** (harness ready in `backend/tests/benchmark_v6_providers.py`) |
| **AssemblyAI (Universal-2 / 3.5)** | **B — One-Time Promotional Credit** | **$50 initial free trial** (non-recurring) | **No** upfront | Evaluation / benchmarking only — expires when credit depletes | Standard API privacy | **EXPERIMENTAL BENCHMARK ONLY** (harness ready in `backend/tests/benchmark_v6_providers.py`) |
| **Local On-Device AI (`faster-whisper` CTranslate2 / `nllb-200` / ONNX Runtime Web)** | **E — Self-Hostable Open-Source Model** | **Unlimited ($0)** on user's own CPU/GPU | **No** | **Yes** (MIT / Apache-2.0 / CC-BY-NC-4.0 notice for NLLB-200) | **100% Offline Local** (zero bytes leave device) | **LIVE DESKTOP OPTIONAL MODE** (disabled by default on 3–6 GB phones to prevent OOM) |
| **Cloudflare-Hosted `@cf/deepgram/nova-3`** | **A (Rejected for Non-English)** | `472.73 Neurons/min` HTTP (`10.1×` more expensive than Whisper Turbo) | **No** | Yes, **English-only** | Zero Data Retention | **EXPLICITLY EXCLUDED FOR NON-ENGLISH** (live benchmark proved HTTP 400 on `ar/ur/fa/bn/tr` and `100%–258%` WER under `multi`) |
| **DeepL API Free** | **F / Retired** | Retired for new accounts (replaced by non-resetting 1M-char Developer eval credit) | Credit card previously required | Excluded for new deployments | — | **EXCLUDED** |
| **Hugging Face ZeroGPU** | **C / D — Dev/Demo Spaces Only** | `5 min/day` GPU free (`2 min/day` guest) on HF Spaces | **No** | **No** — tiny daily GPU allowance unsuitable as a public backend | — | **EXCLUDED** |
| **NVIDIA NIM Free Developer Program** | **C — Development/Testing-Only Access** | Prototype evaluation credits | **No** | **NO** — Developer Program terms explicitly forbid public end-user production (requires paid NVIDIA AI Enterprise) | — | **EXCLUDED** |

---

## 2. Reassessment of Core Recurring Providers

### A. Groq Speech API (`console.groq.com/docs/speech-to-text`, `rate-limits`)
1. **Strict Model Capability Boundary:**
   - `whisper-large-v3-turbo` supports **`/openai/v1/audio/transcriptions` ONLY** — fast multilingual transcription with native word-level and segment-level `verbose_json` timestamps. It does **NOT** support `/audio/translations`.
   - `whisper-large-v3` supports **both** `/audio/transcriptions` and `/audio/translations` (direct speech-to-English), though Bayan Studio prefers `whisper-large-v3-turbo` transcription + `llama-3.3-70b-versatile` contextual translation so users receive **both** original Arabic/Urdu/Bengali script AND glossary-faithful English subtitles with intact word timestamps.
2. **Free-Tier Quotas & Guardrails:**
   - Documented free limits: **20 RPM**, **2,000 RPD**, **7,200 audio seconds/hour** (`2 hrs/hr`), **28,800 audio seconds/day** (`8 hrs/day`), **25 MB** max upload file size, hard-stopped via HTTP `429` (no automatic paid overage on Free tier).
   - Quotas are **shared organization-wide** across a single legitimate account. Bayan Studio protects the shared quota with a `26,000 s/day` hard cap (`worker/wrangler.toml`), live `x-ratelimit-remaining-requests` / `retry-after` cooldowns, 60-second mono chunks (`~1.92 MB` WAV or `~480 KB` M4A — well under `25 MB`), and strictly forbids multi-account rotation.

### B. Cloudflare Workers AI (`developers.cloudflare.com/workers-ai/platform/pricing`)
Live catalog query on our Cloudflare account verified exact active model IDs and Neuron rates (`1,000 Neurons = $0.011` equivalent; first `10,000 Neurons/day` free):
- `@cf/openai/whisper-large-v3-turbo`: **`$0.000513 / audio min` = `46.64 Neurons/min`** (primary ASR).
- `@cf/openai/whisper` (legacy base/small): slower and `2×–6×` worse WER (strictly emergency fallback).
- `@cf/deepgram/nova-3`: **`$0.0052 / min` HTTP = `472.73 Neurons/min`** (`$0.0092/min` WebSocket = `836.36 Neurons/min`) — **empirically failed all 8 non-English languages**; excluded from non-English routing.
- `@cf/meta/llama-4-scout-17b-16e-instruct`: contextual dialect-aware subtitle translation (`~16.7 Neurons/min` of transcript text measured via live D1 accounting).
- `@cf/meta/m2m100-1.2b`: `$0.342 / M tokens` fallback MT (lower dialect fidelity than Llama-4-Scout; kept strictly as fallback).
- **Critical Correction:** Combined end-to-end translated-video cost is **`~63.3 Neurons/audio min`** (ASR + contextual MT), yielding **~145 translated audio minutes/day** within our `9,200`-Neuron daily safety guard — NOT the ~214 minutes/day ASR-only figure.

---

## 3. Newly Investigated Providers Summary

1. **Microsoft Azure AI Speech F0:** Genuine recurring `5 hrs/month` free real-time STT with dedicated Arabic dialect locales (`ar-SA`, `ar-EG`, `ar-AE`, `ar-LB`, `ar-MA`), `bn-BD`, `ur-PK`, `fa-IR`, `tr-TR`, and word timestamps via short-audio REST (`<= 60 s` PCM WAV/OGG). Key constraints: **no batch transcription in F0**, Speech Translation requires WebSocket Speech SDK (not short-audio REST), and standard Azure signup asks for a credit card (exempt under *Azure for Students*).
2. **Google Gemini 3.5 Transcribe & `gemini-3.5-flash-lite`:** Technically strong (85+ languages, experimental word timestamps & diarization, custom vocabulary, contextual translation), **but** Google's Free Tier terms permit review and product-improvement training on submitted content outside EEA/UK. Implemented strictly behind an explicit opt-in consent checkbox (`X-Bayan-Gemini-Consent: true`) and never used automatically for private user media.
3. **OpenRouter Free Models (`nvidia/nemotron-3-nano-30b-a3b:free`, `openrouter/free`):** Useful strictly as a lightweight **text-only** contextual translation overflow (`50 RPD / 20 RPM` cap on `$0` unfunded accounts) or personal BYOK translation engine. Never used for audio transcription, and gated behind opt-in consent because free community endpoints may log prompts.
4. **Deepgram Nova-3 (`$200` credit) & AssemblyAI (`$50` trial):** Classified strictly as **Category B one-time promotional credits** for controlled comparative benchmarking — never depended upon for recurring public production uptime.

---

## 4. Optional Personal API Key Mode (BYOK)

To let power users scale beyond Bayan Studio's shared free daily capacity without ever introducing subscriptions or paid server bills, v6.1 implements **Optional Personal API Key Mode (BYOK)**:
- **Not required for normal use** — tucked inside a collapsed Settings card labeled *"Not Required"*.
- **Session-only client storage:** Stored strictly in `window.sessionStorage` (`bayan_byok_session_v1`), cleared automatically when the tab closes; never written to `localStorage` or IndexedDB.
- **Zero server persistence or logging:** Sent per request over HTTPS via `X-Bayan-BYOK-*` headers (`worker/src/index.ts`), held strictly in request-scoped Worker memory, never written to D1/KV, never logged, never echoed back, and bypassed on shared D1 `chunk_cache` and shared quota counters.
- **Transparent policy:** Clearly informs the user that their own provider quotas and privacy terms apply.
