# Bayan Studio V6.3 — AI Accuracy & Reliability QA Report

**Measured Date:** 2026-12-11 (UTC)  
**Target Endpoint:** `https://bayan-studio-api.bayan-studio.workers.dev` (Worker `6.3.0`)  
**Benchmark Script:** `backend/tests/benchmark_v63_reliability.py`  
**Raw Machine-Readable Output:** `backend/tests/fixtures_generated/v63_reliability_benchmark.json`

---

## 1. Dataset Provenance & Evaluation Methodology

- **Fixture Set:** 10 short spoken fixtures (Arabic MSA Historical/Scholarly, Arabic MSA Technical, Egyptian Arabic `ar-eg`, Gulf Arabic `ar-sa`, Levantine Arabic `ar-lb`, Moroccan Darija `ar-ma`, Arabic-English Code-Switching, Bengali `bn`, Urdu `ur`, Persian `fa`) plus 1 continuous 92-second Arabic multi-chunk recording (`long_arabic_multichunk.wav`, split across the 60-second chunk boundary into Chunk 0 `0.0–60.0s` and Chunk 1 `60.0–92.09s`).
- **Licensing:** All audio fixtures are generated deterministically from original author-written sentences using Microsoft Edge Neural TTS (`edge-tts`) solely for regression benchmarking. Zero third-party copyrighted audio is included.
- **Separation of ASR vs. Translation:** ASR accuracy (WER/CER, proper-name recall, script integrity, word-timestamp count, latency) is measured with `target_language=none` so translation never obscures speech errors. Translation quality is measured independently via `POST /v1/translate-segments` using identical ground-truth Arabic reference sentences and a 6-term scholarly glossary.
- **Metrics:** Word Error Rate (WER) and Character Error Rate (CER) computed via normalized Levenshtein edit distance (`backend/tests/test_core_logic.py::compute_wer_cer`). Note: standard Bengali sentence-final punctuation `।` (`U+0964`, shared Unicode codepoint with Devanagari Danda) accounts for the single non-Bengali codepoint in Bengali outputs; zero Devanagari letters appeared in any Bengali or Urdu transcript.

---

## 2. Speech Recognition (ASR) Benchmark Results

| Language / Dialect (`n=1` per fixture) | Groq Whisper Large-v3 Turbo (WER / CER / ms) | Groq Whisper Large-v3 (WER / CER / ms) | Cloudflare Whisper Turbo (WER / CER / ms) | Gemini 3.5 Transcribe Opt-In (WER / CER / ms) |
| --- | --- | --- | --- | --- |
| Arabic MSA (Historical/Scholarly) | 16.7% / 15.8% / 1,610 ms | **8.3% / 2.0% / 1,754 ms** | 16.7% / 15.8% / 3,640 ms | 12.5% / 14.8% / 2,302 ms |
| Arabic MSA (Technical) | **0.0% / 0.0% / 1,257 ms** | **0.0% / 0.0% / 1,785 ms** | **0.0% / 0.0% / 2,402 ms** | Not run (subset) |
| Egyptian Arabic (`ar-eg`) | 41.2% / 13.3% / 1,572 ms | 35.3% / 10.7% / 1,725 ms | 23.5% / 6.7% / 2,655 ms | **11.8% / 4.0% / 2,457 ms** |
| Gulf Arabic (`ar-sa`) | **6.2% / 1.5% / 1,582 ms** | 12.5% / 2.9% / 1,925 ms | **6.2% / 1.5% / 3,355 ms** | Not run (subset) |
| Levantine Arabic (`ar-lb`) | 62.5% / 19.4% / 1,671 ms | **31.2% / 12.5% / 1,678 ms** | 56.2% / 18.1% / 3,538 ms | Not run (subset) |
| Moroccan Darija (`ar-ma`) | 25.0% / 4.4% / 1,519 ms | 25.0% / 5.5% / 1,683 ms | 25.0% / 4.4% / 2,382 ms | **12.5% / 2.2% / 2,474 ms** |
| Arabic-English Code-Switching | 52.9% / 47.9% / 1,621 ms | 58.8% / 50.0% / 1,967 ms | 52.9% / 47.9% / 2,467 ms | 52.9% / 51.1% / 2,806 ms |
| Bengali (`bn`) | 63.6% / 21.1% / 1,741 ms | 72.7% / 19.3% / 1,902 ms | 81.8% / 22.8% / 4,929 ms | **0.0% / 0.0% / 2,407 ms** |
| Urdu (`ur`) | **7.1% / 2.0% / 1,539 ms** | **7.1% / 2.0% / 1,623 ms** | **7.1% / 2.0% / 4,677 ms** | HTTP 429 (free RPM cap) |
| Persian (`fa`) | **0.0% / 0.0% / 1,606 ms** | 8.3% / 2.2% / 1,680 ms | **0.0% / 0.0% / 4,057 ms** | Not run (subset) |

### Key ASR Findings & Honest Weaknesses
1. **Numeral normalization explains MSA Historical WER:** On `arabic_msa_history`, Whisper Turbo transcribed `661` as Western digits while the reference spelled `ستمئة وواحد وستين`; all 4 proper nouns (`ابن تيمية`, `حران`, `دمشق`, `القرآن`) scored `100%` recall across every tested engine.
2. **Whisper Large-v3 significantly outperforms Turbo on Levantine Arabic:** WER dropped from `62.5%` (Turbo) to `31.2%` (Large-v3) with only `+7 ms` latency difference (`1,678 ms` vs `1,671 ms`), validating exposing `Groq Whisper Large-v3` as an explicit selectable model in Studio.
3. **Bengali and Egyptian/Moroccan dialects are genuine Whisper weak spots:** Whisper outputs phonetic Bengali approximations (`63.6%–81.8%` WER), whereas opt-in **Gemini 3.5 Transcribe** scored `0.0%` WER on Bengali, `11.8%` on Egyptian, and `12.5%` on Moroccan — at the trade-off of `0` native word-level timestamps (sentence-proportional projection only), strict free-tier RPM limits (hit HTTP `429` after 5 rapid back-to-back calls), and Google Free Tier data-review terms requiring explicit user opt-in.
4. **Arabic-English code-switching weakness:** Passing an explicit `ar` hint caused every engine to transliterate embedded English words (`deploy`, `Cloudflare`, `subtitles`, `YouTube`) into Arabic script (`ديبلوي`, `كلادفلر`, `السبتيتلز`), causing `52.9%–58.8%` WER. Users working with heavy code-switching should keep spoken language on `Auto-detect` and use the inline caption editor.
5. **Script confusion check:** Zero Devanagari letters appeared in Urdu or Bengali outputs across all tested providers (`100%` native Urdu Nastaliq/Arabic letters, `100%` native Bengali letters excluding shared danda `।`).
6. **Limitation:** These fixtures are clean synthetic neural voices (`n=1` per dialect/language). Real noisy field recordings, multi-speaker overlap, and heavy reverberation will yield higher WER than synthetic speech.

---

## 3. Independent Translation Benchmark (Ground-Truth Arabic → English)

Five reference Arabic cues (Scholarly Hijri, Islamic Terminology, Egyptian Idiom, Gulf Colloquial, Moroccan Darija) with a 6-term scholarly glossary were sent directly to `POST /v1/translate-segments`:

| Provider / Actual Model | HTTP & Latency | Key Term & Glossary Match | Human-Reviewable Notes |
| --- | --- | --- | --- |
| **Groq** (`qwen/qwen3.8-27b` fallback from `gpt-oss-120b`) | `200` (`2,251 ms`) | `14/14` (`100.0%`) | Preserved `Ibn Taymiyyah`, `Harran`, `661 AH`, `Ibn al-Qayyim`, `Damascus`, `Tawheed`, `Noble Qur'an`, `Prophetic Sunnah`. Minor dialect nuance miss: translated Moroccan `نوجدو` ("prepare/produce") as *"find"*. |
| **Cloudflare Workers AI** (`@cf/meta/llama-4-scout-17b-16e-instruct`) | `200` (`6,884 ms`) | `14/14` (`100.0%`) | Preserved all 14 terms and glossary entries, **and** accurately captured Moroccan `نوجدو` as *"produce the new video"* and Egyptian `متشيلش هم` as *"Don't worry"*. |
| **Google Gemini Flash-Lite** (consented) | `503` (`GEMINI_UNAVAILABLE`) | Not scored | Expected cooldown from hitting Google Free Tier RPM `429` during Part 1 immediately prior (zero silent fallback when `allow_fallback=false`). |
| **OpenRouter Free** (`openrouter/free`, consented) | `429` (`OPENROUTER_429`) | Not scored | Upstream community `:free` endpoint rate-limited; Worker returned structured `429 QUOTA_EXHAUSTED` with zero paid fallback. (Previously verified `200` in V6.3 routing matrix on `nvidia/nemotron-3.5-super-vl:free`.) |

---

## 4. Subtitle Timing, Chunk Alignment & Error-Correction Verification

- **92-Second Multi-Chunk Boundary Test (`long_arabic_multichunk.wav`):**
  - Chunk 0 (`offset=0.0s`, `dur=60.0s`): HTTP `200`, `13` segments spanning `0.00s – 60.00s`.
  - Chunk 1 (`offset=60.0s`, `dur=32.09s`): HTTP `200`, `6` segments spanning `61.64s – 91.06s`.
  - Combined audit: **`19` segments, `0` overlaps, `0` invalid timestamps, `boundary_monotonic_ok = true`**.
- **Caption Correction Reliability Fixes Applied in V6.3:**
  - Fixed HTML5 `<input type="number" step="0.05">` validation rejection on decimal timestamps (e.g., `5.84`) by changing to `step="0.01"`.
  - Added `preserveOrRescaleWordTimings()` in `frontend/src/engine/subtitleSync.ts`: editing English translation text now preserves original ASR word-level timestamps byte-for-byte; adjusting segment start/end boundaries proportionally rescales existing word cadence instead of destroying it.
  - Added `mergePreservingManualEdits()` so re-running AI preserves manually edited (`edited === true`) captions across overlapping spans while refreshing unedited regions.
  - Added per-segment **Re-translate (AI)** button in the inline caption editor calling `POST /v1/translate-segments` with the user's selected translation provider while keeping word timestamps and all other captions untouched.
  - Added dialect aliases (`ar-msa`, `ar-gulf`, `ar-lev`, `ar-levantine`, `ar-egyptian`, `ar-moroccan`) in `worker/src/providers/types.ts` so every dialect selector maps cleanly to explicit `ar` Whisper hinting.
- **Automated Unit Tests (`subtitleSync.ts`):** `5/5` assertions passed (`exit 0`): exact word-timing preservation on translation edit, monotonic word rescaling on timestamp shift, manual-edit preservation on re-run, zero-overlap long-cue splitting, and numeric-group preservation (`661 AH`) in balanced 2-line wrapping.
