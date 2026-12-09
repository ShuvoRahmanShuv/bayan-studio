# Bayan Studio v5.2 — Mobile Cloud AI Provider Research & Benchmark

**Date:** 2026-12-09  
**Goal:** Replace heavy on-device Whisper/NLLB WASM models on 3 GB–6 GB Android phones with a fast, accurate, privacy-respecting, `$0`-forever hosted speech-recognition and translation pipeline behind a secure Cloudflare Worker gateway.

---

## 1. Provider Comparison Matrix

| Provider | ASR Model(s) | Translation Model(s) | Free Tier Structure | Word Timestamps | Privacy / Model Training | Mandatory Billing / Card? | Verdict |
|---|---|---|---|---|---|---|---|
| **Cloudflare Workers AI** | `@cf/openai/whisper-large-v3-turbo`, `@cf/openai/whisper`, `@cf/deepgram/nova-3` | `@cf/meta/llama-4-scout-17b-16e-instruct`, `@cf/meta/m2m100-1.2b` | **10,000 FREE Neurons/day** forever (resets 00:00 UTC). Hard-stops on Workers Free plan (`46.63` Neurons/audio min -> ~150–214 free audio min/day). | **Yes** (`words[]` + `segments[]` + `vtt` verified live) | **Zero Data Retention (ZDR)**; audio & text are **NOT** used for model training | **No** (hard-stops at 10k Neurons/day on Free plan) | **PRIMARY PROVIDER (Active live out-of-the-box for `$0`)** |
| **Groq Speech API** | `whisper-large-v3-turbo`, `whisper-large-v3` | Separate `/audio/translations` or Groq Llama | Free tier: **2,000 req/day**, **~7,200 audio sec/hour** (2 hrs/hr), **25 MB** direct upload limit, 10s minimum tracked duration. Org-shared limits. | **Yes** (`verbose_json` word & segment timestamps) | Standard self-serve API terms (not enterprise ZDR by default; review terms before sensitive uploads) | **No** (returns `429` at limit) | **OPTIONAL HIGH-VOLUME BOOST (Supported server-side via optional `GROQ_API_KEY` Worker secret)** |
| **Google Gemini API (Free Tier)** | Gemini multimodal audio | Gemini multimodal | Ongoing free tier (RPM/RPD limits) | Partial / prompt-approximated (not forced-aligned) | **DISQUALIFIED:** Outside EEA/UK, free-tier audio inputs & outputs **are used to train Google models and may be read by human reviewers** | No | **REJECTED for user privacy** |
| **AssemblyAI** | Universal-2 / Slam-1 | External / LeMUR | **$50 one-time signup credit** (not a permanent renewing free tier); max 5 concurrent jobs | Yes | Does not train on customer data | No card for credit, expires when credit ends | **REJECTED (non-renewing credit)** |
| **Deepgram** | Nova-3 / Flux | ASR only (needs separate MT) | **$200 one-time signup credit** (not a permanent renewing free tier) | Yes | Does not train on customer data | No card for credit, expires when credit ends | **REJECTED (non-renewing credit; `@cf/deepgram/nova-3` is available via Workers AI if needed)** |

---

## 2. Live 9-Language Benchmark on Cloudflare Workers AI

All 9 verified multilingual test audio fixtures (`backend/tests/fixtures_generated/*.mp3`) were tested live against `@cf/openai/whisper-large-v3-turbo` (`task: "transcribe"`) followed by a head-to-head translation comparison between `@cf/meta/m2m100-1.2b` and contextual batch translation via `@cf/meta/llama-4-scout-17b-16e-instruct` (`temperature: 0.1`):

| Language / Dialect | Audio Size | ASR Latency (`whisper-large-v3-turbo`) | Word Timestamps | `m2m100-1.2b` Latency & Quality | `llama-4-scout-17b` Latency & Quality |
|---|---:|---:|:---:|---|---|
| **Arabic MSA (Historical)** | 69.6 KB | **3.04 s** | Yes (`2` segs) | `2.39 s` — **Poor:** *"Hamid, the son of Timiah, was born in... 661 to emigrate"* | **`1.56 s` — Excellent:** *"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH. He then moved with his family to Damascus..."* |
| **Egyptian Arabic** | 47.8 KB | **1.91 s** | Yes (`2` segs) | `1.90 s` — **Poor:** Hallucinated *"Ladies and gentlemen"* | **`1.24 s` — Excellent:** *"How are you, my friend? Let's talk about the importance of time management and how we can get our work done without stress."* |
| **Gulf Arabic** | 53.7 KB | **2.30 s** | Yes (`1` seg) | `0.99 s` — **Poor:** Translated *"شلونك"* as *"Shannon"* | **`0.79 s` — Excellent:** *"How are you, my brother? Today, we want to review the new project plan and make sure everything is ready before the meeting."* |
| **Levantine Arabic** | 38.0 KB | **4.93 s** | Yes (`1` seg) | `1.27 s` — **Poor:** Dropped greeting and garbled schedule/task meaning | **`1.17 s` — Excellent:** *"How are you, Fadi? Today we want to talk about studying and organizing the schedule so we can get the task done on time."* |
| **Urdu** | 30.5 KB | **1.45 s** | Yes (`1` seg) | `0.85 s` — **Weak:** Lost *"روشنی"* (*"light"*): *"because it is knowledge"* | **`0.70 s` — Excellent:** *"Acquiring knowledge is very essential for every human being, as knowledge is light."* (Clean Nastaliq script, zero Hindi drift) |
| **Persian (Farsi)** | 30.1 KB | **3.15 s** | Yes (`1` seg) | `1.90 s` — Good | **`1.15 s` — Excellent:** *"Learning history and science helps humans build a better future."* |
| **Bengali** | 30.0 KB | **1.65 s** | Yes (`1` seg) | `1.49 s` — **Broken:** Hallucinated *"Amra's history and songwriting"* | **`0.84 s` — Excellent:** *"Today we will discuss briefly about the importance of acquiring knowledge and history."* (Zero Devanagari drift) |
| **Turkish** | 37.7 KB | **2.00 s** | Yes (`1` seg) | `1.34 s` — Good | **`0.68 s` — Excellent:** Accurate technical English |
| **English (Baseline)** | 46.7 KB | **1.59 s** | Yes (`1` seg) | N/A (pass-through) | N/A (pass-through, verbatim transcript + word timings) |

---

## 3. Selected Production Cloud AI Architecture

1. **Speech Recognition (`@cf/openai/whisper-large-v3-turbo` on Cloudflare Workers AI; optional Groq `whisper-large-v3-turbo` boost when `GROQ_API_KEY` secret is present):**
   - Runs server-side inside our dedicated Cloudflare Worker API (`bayan-studio-api`).
   - Returns exact `segments[]` + `words[]` timestamps and detected language, preserving original Arabic/Urdu/Persian/Bengali/Turkish transcripts for **bilingual** and **original-only** subtitle tracks.
   - Audio is compressed client-side to lightweight mono chunks (`<= 60s`–`90s` per chunk, `< 2.5 MB` each) so even a 10-minute video stays well within both Cloudflare Worker memory limits (`128 MB`) and Groq's `25 MB` direct upload cap without ever uploading full video frames.
2. **Contextual Timestamp-Preserving Translation (`@cf/meta/llama-4-scout-17b-16e-instruct` with `@cf/meta/m2m100-1.2b` automatic fallback):**
   - Translates cue arrays as structured JSON (`[{ "id": 0, "text": "..." }]`) in batched requests so the model sees surrounding sentence context, accurately renders Arabic dialects (Egyptian, Gulf, Levantine, Maghrebi), preserves Hijri dates (`AH`), proper names, and Islamic/scholarly terminology, and **never shifts or invents subtitle timestamps** (timestamps remain locked 1:1 to source ASR segment & word boundaries).
   - Client-side scholarly glossary normalization still runs post-translation for user-defined custom terminology.
3. **Zero-Cost Guarantee:**
   - Cloudflare Workers Free plan hard-stops at 10,000 Neurons/day with zero credit card or overage billing.
   - Our Worker additionally tracks estimated daily Neuron consumption and per-session/per-IP quotas in Cloudflare KV (with safe in-memory isolate fallback), stopping gracefully with an informative `429 Quota Exhausted` + reset timestamp (`00:00 UTC`) before hitting provider limits.
