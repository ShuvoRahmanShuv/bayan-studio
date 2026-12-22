# Bayan Studio V9.0.0 — AI Provider Acquisition, Azure Credit & Gap-Free ASR Benchmarks

**Measured Date:** December 22, 2026  
**Benchmark Fixture:** Real Arabic Fiqh lecture (`69be49075e3643809507ece4f6b6224c_12232_.mp4`, Shaykh Ibn Uthaymeen on *Salat al-Janazah*, `147.29s`, continuous speech with no >1.5s silence until `130.6s`).  
**Staging Worker:** `https://v90-staging-bayan-studio-api.bayan-studio.workers.dev` (`0%` production traffic; live V8.4.0 production remains untouched).

---

## 1. Provider Acquisition & Policy Inventory (Zero Payment Cards / Zero Paid Fallbacks)

| Provider | Region / Endpoint | Status (2026-12-22) | Hard Cost Protection | Production Auto-Routing Policy |
|---|---|---|---|---|
| **Groq Cloud** | Global (`api.groq.com`) | **Live Active (`200`)** | Hard Worker daily budget (`26,000s/day`) + zero card | **Primary ASR + Bangla/Multilingual MT** (`whisper-large-v3-turbo` / `openai/gpt-oss-120b`) |
| **Cloudflare Workers AI** | Edge (`env.AI`) | **Live Active (`200`)** | Hard Worker daily budget (`9,200 Neurons/day`) | **ZDR Automatic Failover ASR + Primary EN MT** (`@cf/openai/whisper-large-v3-turbo`, `@cf/meta/llama-4-scout-17b-16e-instruct`) |
| **Alibaba Cloud Model Studio (Qwen)** | Singapore (`ap-southeast-1`, `ws-81qcpmw73r69ma0f`) | **Key Acquired & Stored on V9 Staging** (`GET /models` & `/embeddings` = `200`; `qwen-audio-3.1-asr-flash` returned `QWEN_400` under workspace `RISK.RISK_CONTROL_REJECTION`) | **Stop-on-Exhaust (`AllocationQuota.FreeTierOnly`, HTTP 403 hard stop at \$0)** enabled on all 12 free-quota Speech/Embedding models (expire `2027-03-23`) | **Optional Manual ASR Selector Only** (never in `auto`; no free text-only LLM quota on this account; zero PAYG fallback) |
| **SambaNova Cloud** | US (`api.sambanova.ai/v1`) | **Key Acquired & Stored on V9 Staging** (`GET /models` = `200`; Free Tier `gpt-oss-120b` returned `429` high demand) | Free Tier (`20 RPM / 20 RPD / 200K TPD`), zero card attached | **Strictly Preview / Benchmark-Only Opt-In** (explicitly excluded from `auto` production traffic) |
| **Google Gemini AI Studio** | Global (`generativelanguage.googleapis.com`) | **Live Active (Opt-In Consent)** | Free tier only; strict consent gate | **Opt-In Only** (explicit consent required per Google Free Tier review terms) |
| **OpenRouter (`:free`)** | Global (`openrouter.ai`) | **Live Active (Opt-In Text Only)** | Strictly `:free` models only, `45 req/day` cap | **Opt-In Text Translation Only** (audio NEVER sent to OpenRouter) |
| **Microsoft Azure Free Trial Credit** | East US (`eastus.api.cognitive.microsoft.com`, existing `ShuvoRahmanShuv` resource) | **\$200.00 remaining (\$0.00 used), expires Jan 8, 2027**; key kept strictly transient in RAM during benchmark (NOT stored in Worker secrets) | No auto-PAYG upgrade; zero Marketplace programmatic offers enabled; key cleared immediately after benchmark | **Benchmark & Evaluation Only** — NOT wired into public Worker secrets to guarantee \$0 post-expiry risk |

### Additional No-Card Providers Surveyed (Priority 2C)
- **Z.AI (Zhipu GLM):** Permanent \$0 free tier on `glm-4.7-flash` / `glm-4.5-flash` (no card); no active session on workstation during run — candidate for future manual opt-in.
- **SiliconFlow:** Free inference tier on `tencent/Hunyuan-MT-7B` (specialized MT); no active session — candidate for future opt-in.
- **NVIDIA NIM:** Free developer prototyping (~40 RPM, non-commercial evaluation terms only — excluded from public SaaS production).
- **Mistral AI (La Plateforme Free / Experiment):** Requires phone verification + data-training opt-in — not enabled for silent auto-routing.
- **Cerebras / Cohere:** Free evaluation tiers with strict RPD/monthly limits (1,000 req/mo trial on Cohere) — kept out of primary SaaS loop.
- **DeepSeek / MiniMax First-Party:** Verified paid-only first-party APIs — excluded under strict \$0 rule.

---

## 2. Root Cause & Measured Fix: ~33-Second Missing Arabic Subtitle Gap (`12232_.mp4`)

### Root Cause Confirmed on Real Audio
In V8.4, audio was split into unoverlapped **60-second chunks** (`chunk60_0.wav` = `0–60s`). Whisper's native encoder operates on **30.0-second windows**. When the speaker paused briefly after a question at `33.08s`, Whisper `whisper-large-v3-turbo` on Groq aborted decoding the second 30s half of Chunk 0, silently dropping **`24.82 seconds` of continuous Hadith recitation (`[33.08s – 57.90s]`)** and missing 8 of 12 key Fiqh terms.

### Real 4-Way Benchmark on `12232_.mp4` (`147.29s` Arabic Lecture)

| Pipeline / Provider | Wall Time | Realtime Speed | Cues in `[33.1s–57.9s]` Window | Max Gap (sec) | Unresolved Spoken Gaps (`>=2.5s`) | Fiqh Term Hits (`/12`) | Cost |
|---|---:|---:|---:|---:|---:|---:|---|
| **V8.4 Baseline — Groq `whisper-large-v3-turbo` (60s unoverlapped chunks)** | `40.75s` | `3.61×` | **0 cues (DROPPED 24.82s!)** | `24.82s` | **1 severe (`24.82s`)** | `4 / 12` | \$0.00 |
| **V8.4 Baseline — Cloudflare `@cf/openai/whisper-large-v3-turbo` (60s chunks)** | `70.09s` | `2.10×` | Present | `3.60s` | `1 minor (`3.60s`)` | `6 / 12` | \$0.00 |
| **Azure East US `MAI-Transcribe-2.5` (Enhanced + Islamic PhraseList + Diarization)** | **`4.74s`** | **`31.08×`** | Full (`219` words, `4` speakers) | **`2.42s`** | **`0`** | **`11 / 12`** | `~$0.0041` (Credit expires Jan 8, 2027) |
| **V9.0.0 Free Pipeline — VAD + `<=26s` Overlapping Chunks (`2.0s` overlap) + Fiqh Prompt + Auto Gap Recovery (`v90-staging` Groq)** | **`34.87s`** | **`4.22×`** | **8 cues recovered (`33.26s–57.90s`)** | **`2.86s`** | **`0` (`1` tail gap `[140.26–144.22s]` auto-recovered!)** | **`10 / 12`** | **\$0.00** |

### Additional Live Verification Results (`v90-staging`)
- **Translation Completeness (25s–65s recovered Hadith window):**
  - Arabic → English (`cloudflare_workers_ai`, `@cf/meta/llama-4-scout-17b-16e-instruct`): `HTTP 200`, `0` missing segments.
  - Arabic → Bangla (`groq_speech_api`, `openai/gpt-oss-120b`): `HTTP 200`, `0` missing segments.
- **Azure `MAI-Transcribe-2.5` Extra Findings:**
  - Egyptian Arabic (`arabic_egyptian.wav`, `8.16s`): `2.28s` latency, `17` word timestamps, `0` gaps (`~$0.00023`).
  - Bengali (`bengali_narration.wav`): Revealed API constraint `Enhanced mode with model requires at most one locale` (must pass `["bn-BD"]` alone, not 2 locales).
- **AI Caption Style Generator (`POST /v1/generate-style`):**
  - Live `v90-staging` returned `HTTP 200` (`cloudflare_style_ai`) with all 30 structured visual style properties validated and zero transcript/timestamp mutation capability.
