# Bayan Studio v6.2 — Final Multilingual QA & Production Acceptance Report

**Acceptance Date:** 2026-12-09  
**Live Production API:** `https://bayan-studio-api.bayan-studio.workers.dev` (`API_VERSION = "6.2.0"`, `Version ID: 6223bc2e-d402-4de5-801a-edca727a6633`)  
**Live Production Website:** `https://bayan-studio.pages.dev/` & `/studio/`  
**Native Release:** `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v6.2.0`

---

## 1. Final 7-Language Live QA Matrix: Groq vs. Cloudflare Workers AI

Evaluated on `2026-12-09` through the live production Worker against the **exact same 7 verified audio fixtures** (`backend/tests/fixtures_generated/`) using `compute_wer_cer()`. **Overall transcription accuracy (`WER` / `CER`) is reported strictly separately from native-script purity (`Native Script %`).**

| Language / Dialect | Groq `whisper-large-v3-turbo` (Live Primary) | Cloudflare `@cf/openai/whisper-large-v3-turbo` (Live Failover) | Groq Full `whisper-large-v3` (32-Layer Comparison) | English Translation Comparison (Cloudflare `llama-4-scout` vs. Groq `openai/gpt-oss-120b` / `qwen3.8-27b`) |
|---|---|---|---|---|
| **Arabic MSA** (`arabic_msa_history.mp3`) | **WER `16.7%` / CER `15.8%`** *(digits `661` vs spelled)* · Script `100.0%` · `21` words · `4.70 s` | **WER `16.7%` / CER `15.8%`** · Script `100.0%` · `22` words · `4.86 s` | **WER `8.3%` / CER `2.0%`** (**best**) · Script `100.0%` · `23` words · `3.65 s` (exact spelled `ستمائة وواحد وستين`) | Both accurate on `Ibn Taymiyyah`, `Harran`, `661 AH`, `Damascus`. Groq `gpt-oss-120b` (`1.04 s`) produced cleaner punctuation & scholarly phrasing (`"pursued knowledge and memorized the Qur'an"`). |
| **Egyptian Arabic** (`arabic_dialect_egyptian.mp3`) | **WER `41.2%` / CER `13.3%`** · Script `100.0%` · `18` words · `3.59 s` | **WER `23.5%` / CER `6.7%`** (**better ASR**) · Script `100.0%` · `18` words · `4.56 s` | *Not run on Egyptian* | Cloudflare `llama-4-scout` on Cloudflare ASR: clean natural English; on noisier Groq Turbo ASR, Groq `qwen/qwen3.8-27b` (`1.35 s`) recovered the exact conversational meaning better (`"Hey buddy, how are you? Let's talk about the importance of time management..."`). |
| **Gulf Arabic** (`arabic_dialect_gulf.mp3`) | **WER `6.2%` / CER `1.5%`** · Script `100.0%` · `16` words · `3.38 s` | **WER `6.2%` / CER `1.5%`** · Script `100.0%` · `16` words · `3.22 s` | *Exact tie at `6.2%` WER* | Both accurate (`"How are you, my brother? Today we want/need to review the new project plan and make sure everything is ready before the meeting"`). Groq `gpt-oss-120b`: `0.86 s`. |
| **Levantine Arabic** (`arabic_dialect_levantine.mp3`) | **WER `62.5%` / CER `19.4%`** *(misheard "on time" as "WhatsApp")* · Script `100.0%` · `15` words · `2.93 s` | **WER `56.2%` / CER `18.1%`** *(also misheard "WhatsApp")* · Script `100.0%` · `14` words · `3.98 s` | **WER `31.2%` / CER `12.5%`** (**best — cut WER in half!**) · Script `100.0%` · `15` words · `2.69 s` | Only Groq Full `whisper-large-v3` heard **`"على الوقت"` (`"on time"`)** accurately, yielding: `"How are you? Today, we want to talk about organizing our study schedule so we can finish all the important stuff on time."` |
| **Urdu** (`urdu_narration.mp3`) | **WER `7.1%` / CER `2.0%`** · Script `100.0%` Nastaliq (`0` Hindi drift) · `14` words · `2.77 s` | **WER `7.1%` / CER `2.0%`** · Script `100.0%` Nastaliq (`0` Hindi drift) · `14` words · `3.44 s` | *Exact tie at `7.1%` WER* | Both exact (`"Acquiring/Gaining knowledge is essential for every human being/everyone, because knowledge is light"`). Groq faster (`2.77 s` ASR, `0.86 s` MT). |
| **Persian / Farsi** (`persian_narration.mp3`) | **WER `0.0%` / CER `0.0%`** (**exact**) · Script `100.0%` · `12` words · `2.25 s` | **WER `0.0%` / CER `0.0%`** (**exact**) · Script `100.0%` · `12` words · `3.19 s` | *Exact tie at `0.0%` WER* | Both exact (`"Learning history and science helps humans/a person build a better future."`). Groq faster (`2.25 s` vs `3.19 s`). |
| **Bengali** (`bengali_narration.mp3`) | **Overall WER `63.6%` / CER `21.1%`** *(phonetic Whisper spelling)* · Native Script **`98.2%`** *(56 Bengali chars + 1 `।` danda punctuation U+0964; `0` Hindi letters)* · `12` words · `2.63 s` | **Overall WER `81.8%` / CER `22.8%`** · Native Script **`100.0%`** · `13` words · `4.57 s` | **Overall WER `72.7%` / CER `19.3%`** (**best CER**) · Native Script **`100.0%`** · `12` words · `2.78 s` | **Honest separation:** Native script purity is `98.2%–100%`, but overall Bengali transcription WER remains high (`63.6%–81.8%`) due to Whisper phonetic spelling (`আম্রা`, `গ্যান`, `শংখে পে`). Despite phonetic ASR variance, both `llama-4-scout` and `gpt-oss-120b` accurately translated the meaning (`"Today we'll discuss the importance of history and acquiring knowledge."`). |

---

## 2. Final Provider Routing, Deduplication & Protection Checklist

| Acceptance Item | Measured Verification Result | Status |
|---|---|---|
| **Groq Primary ASR** | Live primary on `v6.2.0`; `whisper-large-v3-turbo`, `whisper-large-v3`, direct `/audio/translations` (`618 ms`), and `openai/gpt-oss-120b` / `qwen/qwen3.8-27b` all returned `HTTP 200` with verified `x-ratelimit-*` headers (`2,000 req/day`, `7,200 s/hr`). | **PASS** |
| **Cloudflare Automatic Failover** | Live `HTTP 200` verified automatically on upstream failure and explicitly across all 7 languages (`@cf/openai/whisper-large-v3-turbo` + `@cf/meta/llama-4-scout-17b-16e-instruct`). | **PASS** |
| **Gemini Explicit-Consent Route** | Blocked (`HTTP 503`) without consent; consented `gemini-3.5-transcribe` (`4.62 s`) and `gemini-3.5-flash-lite` (`8.65 s`) both returned `HTTP 200`. | **PASS** |
| **OpenRouter Free-Only Route** | Blocked without consent; strict `:free` allowlist verified (`openrouter/free` -> `liquid/lfm-3-1.7b:free`, `HTTP 200` in `3.35 s`); `is_free_tier: true` (`50 RPD`). | **PASS** |
| **Azure Speech F0 & Foundry** | Azure Speech F0 honestly `standby_unconfigured` (provided key failed STS across 53 regions; guide in `docs/AZURE_F0_ACTIVATION_REPORT.md`). Azure Foundry excluded (PAYG). | **VERIFIED HONEST** |
| **D1 Deduplication / Idempotency** | Re-submitting identical `X-Bayan-Job-Id` returned **`HTTP 200` in `0.06 s` (60 ms)** with `cached_idempotent: true` and `0` extra quota consumed. | **PASS** |
| **Quota Exhaustion & Zero Paid Fallback** | Bundled `v6.2.0` Worker passed `4/4` assertions (`429 QUOTA_EXHAUSTED`, `429 SESSION_QUOTA_EXHAUSTED`, `400 JOB_DURATION_EXCEEDED`, `0` AI/fetch calls). | **PASS** |
| **Windows `v6.2.0` Installer & Smoke Test** | `BayanStudio-Setup.exe` (`88.44 MB`) built; unpacked `Bayan Studio.exe` (`6.2.0.0`) launched cleanly (`111.3 MB` RAM, ASAR verified). | **PASS** |
| **Android `v6.2.0` Signed APK/AAB** | `BayanStudio-Android.apk` (`8.22 MB`, `versionCode 620`) & `.aab` (`7.99 MB`) signed with preserved certificate (`apksigner verify` exit `0`). | **PASS** |
| **Physical Samsung Galaxy A24 (4 GB RAM)** | **PENDING YOUR PHYSICAL DEVICE RUN** (`adb devices -l` returned `0` attached devices; do not mark physically accepted until executed on your Galaxy A24 using `docs/GALAXY_A24_TEST_GUIDE.md`). | **PENDING PHYSICAL RUN** |

---

## 3. Actionable Next Step

1. Download and install `BayanStudio-Android.apk` from GitHub Release `v6.2.0` on your Samsung Galaxy A24 (4 GB RAM) and run the 30-second and 3-minute tests in `docs/GALAXY_A24_TEST_GUIDE.md`.
2. *(Optional)* Rotate your Groq, Gemini, and OpenRouter keys anytime via `npx wrangler secret put <NAME>` in your local terminal (zero redeploy needed), and optionally add an active Azure Speech **Free F0** key + region following `docs/AZURE_F0_ACTIVATION_REPORT.md`.
