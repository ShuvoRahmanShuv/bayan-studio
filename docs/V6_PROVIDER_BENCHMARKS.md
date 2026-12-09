# Bayan Studio v6 — Multilingual, Multi-Duration & Load Benchmark Report

**Date:** 2026-12-09  
**Live API Under Test:** `https://bayan-studio-api.bayan-studio.workers.dev` (v6.0.0 — Cloudflare Workers + D1 + Workers AI)  
**Local Desktop Baseline:** Intel i5-8265U CPU (`int8`), `faster-whisper large-v3-turbo` + `nllb-200-600m-int8` (Strict Offline)  
**Untested Standby Providers (Honest Disclosure):** Groq Speech API (`GROQ_API_KEY`) and opt-in Google Gemini Free (`GEMINI_API_KEY`) are fully implemented in `worker/src/providers/` and type-checked, but are **not** included in live API latency rows below until free API keys are added to Worker secrets.

---

## 1. Nine-Language Accuracy & Speed Comparison (Local CPU vs Live Cloud V6)

Evaluated on the verified 9-language multilingual speech dataset (`backend/tests/fixtures_generated/`) using `compute_wer_cer()` against exact ground-truth scripts:

| Language / Dialect | Local CPU WER / CER (`faster-whisper large-v3-turbo` + `nllb-200`) | Local Total Latency (i5-8265U) | Cloud V6 WER / CER (`@cf/openai/whisper-large-v3-turbo`) | Cloud V6 ASR + Llama-4-Scout MT Latency | Native Script & Word Timestamps | English Translation Quality Comparison |
|---|---:|---:|---:|---:|:---:|---|
| **Arabic MSA (Historical)** | `16.7%` / `15.8%` *(digits `661` vs spelled)* | `69.31 s` | **`16.7%` / `15.8%`** *(digits `661` vs spelled)* | **`3.04 s + 1.56 s = 4.60 s`** (**15.1× faster**) | Arabic RTL · `words[]` Yes | **Cloud Llama-4-Scout:** *"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH..."* vs Local NLLB *"son of Timiyah... 661 AD"* |
| **Arabic Egyptian (`ar-eg`)** | `23.5%` / `6.7%` | `~35 s` | **`23.5%` / `6.7%`** | **`1.91 s + 1.24 s = 3.15 s`** | Arabic RTL · `words[]` Yes | Natural conversational English (vs M2M100 hallucinating *"Ladies and gentlemen"*) |
| **Arabic Gulf (`ar-sa`)** | `6.2%` / `1.5%` | `~32 s` | **`6.2%` / `1.5%`** | **`2.30 s + 0.79 s = 3.09 s`** | Arabic RTL · `words[]` Yes | Accurate *"How are you, my brother?"* (vs M2M100 misreading *"شلونك"* as *"Shannon"*) |
| **Arabic Levantine (`ar-lb`)** | `62.5%` / `18.1%` | `29.05 s` | **`56.2%` / `18.1%`** (**better WER**) | **`4.93 s + 1.17 s = 6.10 s`** | Arabic RTL · `words[]` Yes | Preserved greeting, studying, schedule & task meaning cleanly |
| **Urdu (`ur`)** | `7.1%` / `2.0%` | `27.84 s` | **`7.1%` / `2.0%`** | **`1.45 s + 0.70 s = 2.15 s`** | Nastaliq RTL · `words[]` Yes (0 Hindi drift) | *"Acquiring knowledge is very essential for every human being, as knowledge is light."* |
| **Persian / Farsi (`fa`)** | `8.3%` / `2.2%` | `~29 s` | **`0.0%` / `0.0%`** (**exact match**) | **`3.15 s + 1.15 s = 4.30 s`** | Persian RTL · `words[]` Yes | *"Learning history and science helps humans build a better future."* |
| **Bengali (`bn`)** | `63.6%` / `19.3%` | `33.94 s` | **`81.8%` / `22.8%`** *(phonetic spelling variance)* | **`1.65 s + 0.84 s = 2.49 s`** | **100.0% Bengali script (`0` Devanagari)** · `words[]` Yes | Despite phonetic Whisper spelling, Llama-4-Scout accurately translated: *"Today we will discuss briefly about the importance of acquiring knowledge and history."* (vs Local NLLB *"Amra's history"*) |
| **Turkish (`tr`)** | `0.0%` / `0.0%` | `~24 s` | **`0.0%` / `0.0%`** (**exact match**) | **`2.00 s + 0.68 s = 2.68 s`** | Latin · `words[]` Yes | Clean technical English |
| **English (`en`)** | `12.5%` / `11.4%` *(`16` vs `sixteen`)* | `~22 s` | **`12.5%` / `11.4%`** | **`1.59 s` (passthrough)** | Latin · `words[]` Yes | Exact verbatim transcript + word timings |

---

## 2. Live V6 Multi-Duration Benchmarks (Cloudflare Workers + D1 + Workers AI)

Tested live over public HTTPS against `https://bayan-studio-api.bayan-studio.workers.dev/v1/transcribe-chunk` and verified against `GET /v1/jobs/:jobId` in Cloudflare D1 (`bayan-studio-db`):

| Test Duration | Audio Chunks | HTTP Status | Total End-to-End Latency | Real-Time Speedup | Captions Generated | Word Timestamps | D1 Job Tracking Verified |
|---|---:|:---:|---:|---:|---:|---:|:---:|
| **30-second Arabic clip** | `1 × 30 s` | `200 OK` | **`10.28 s`** | **`2.9×` faster than RT** | `8` | Yes | `status: "completed"` |
| **3-minute (180 s) Arabic lecture** | `3 × 60 s` | `200 OK` (`3/3`) | **`64.65 s`** (`15.46 s`, `32.81 s`, `16.37 s`) | **`2.8×` faster than RT** | **`36`** | **`336` word stamps** | `chunks_completed: 3`, `status: "completed"` |
| **10-minute (600 s) video** *(policy check)* | `10 × 60 s` | Allowed (`<= 660 s` Worker cap) | Projected `~3.5–4.0 min` | `~2.6×` RT | `~115–125` | Yes | Not executed in CI loop to conserve shared daily free quota (`~633` Neurons); enforced cap verified in `wrangler.toml` |

---

## 3. Simultaneous Public Request Load & D1 Idempotency Verification

| Test Case | Configuration | Observed Result | Failure Rate |
|---|---|---|---:|
| **4 Simultaneous Public Users** | 4 parallel threads with distinct anonymous `X-Bayan-Session` headers posting Urdu audio simultaneously | **`4/4` returned `HTTP 200` in `9.4 s` total wall time** (`0` dropped requests, `0` rate-limit false positives) | **`0.0%`** |
| **Cross-Isolate D1 Idempotent Retry** | Re-posted exact same `X-Bayan-Job-Id` + `chunk_index=0` from a separate session | Returned **`HTTP 200` in `0.04 s` (40 ms)** with `cached_idempotent: true` and **`0` extra Neurons consumed** | **`0.0%`** |
| **Live Cloudflare D1 `/v1/stats` Accounting** | Queried after all multi-duration + concurrent tests (`8` total requests, `4.03` audio min) | `total_jobs_recorded: 6`, `neurons_estimated: 255` (`~63.3` Neurons/audio min), `errors: 0`, `avg_latency_ms: 11111` | **`0.0%`** |
