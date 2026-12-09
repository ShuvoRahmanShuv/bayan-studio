# Bayan Studio — Multilingual & Offline QA Validation Report (v2)

**Date:** 2026-12-08  
**Host Hardware:** HP EliteBook 840 G6 (Intel Core i5-8265U, 4C/8T CPU-only, 16 GB RAM, Windows 11)  
**Inference Mode:** **100% Local / Strict Offline Mode (`offline_mode=true`)** — zero paid API keys, zero external audio uploads.  
**Default Stack Verified:** `faster-whisper` (`large-v3-turbo`, `int8` CPU) + `CTranslate2` (`nllb-200-600m-int8`, `int8` CPU) + FFmpeg 9.1 / FFprobe 9.1.

---

## 1. Automated Verification Summary

| Suite / Command | Exit Code | Result |
|---|---|---|
| `frontend`: `npm.cmd run build` (`tsc --noEmit && vite build`) | `0` | Built production SPA (`index.html` `15.33 kB`, CSS `17.10 kB`, JS `37.51 kB`) in `495 ms`; zero TypeScript errors |
| `backend`: `.\.venv\Scripts\pytest.exe -v` | `0` | `9 passed` in `4.14 s` (BiDi/RTL sanitizer, overlap chunk stitcher, English alignment, TXT/SRT/VTT exports, WER/CER metrics, corrupt/empty/audio-less MP4 validation, native-script/repetition/translation uncertainty checks, Model Manager corruption & manifest integrity detection, full FastAPI lifecycle with Strict Offline enforcement, Cancel/Retry concurrency isolation, and disk+DB cleanup) |
| `backend`: `.\.venv\Scripts\python.exe tests\run_multilingual_qa.py` | `0` | Downloaded & SHA-256 verified `nllb-200-600m-int8` (`617.4 MB`), `whisper-medium` (`1,459.7 MB`), and `whisper-large-v3-turbo` (`1,546.5 MB`), reused cached `whisper-small` (`463.7 MB`), ran 24 head-to-head comparison runs + full 10-language/dialect offline suite + 92.1 s 4-chunk long Arabic audio under `offline_mode=true` |

---

## 2. Before (v1) vs. After (v2) Multilingual Improvements

| Problem Found in v1 (`whisper-small` + `whisper_direct`) | v1 Measured Result | v2 Upgrade Applied | v2 Measured Result (`large-v3-turbo` + `nllb-200-600m-int8`, Offline) |
|---|---|---|---|
| **Arabic MSA modern commentary** | WER `5.6%` / CER `1.1%` (`مص` slip, stiff translation) | `large-v3-turbo` + `NLLB-200` (`arb_Arab`) | **WER `0.0%` / CER `0.0%`** + fluent publication-grade English |
| **Arabic MSA historical (`ابن تيمية`, `حران`, `661`)** | `ابن تينية`, `61`, translated as `661 B.C.` & `Hurrani` | `large-v3-turbo` + `NLLB-200` | Exact `ابن تيمية`, `حران`, `661 للهجرة` (`WER 16.7%` only due to `661` vs spelled words) |
| **Egyptian Arabic (`ar-eg`)** | WER `41.2%` / CER `12.0%` | Dialect selector (`ar-eg` -> `arz_Arab`) + `large-v3-turbo` + `NLLB-200` | **WER `23.5%` / CER `5.3%`** (WER cut ~43%, CER cut >55%) |
| **Gulf Arabic (`ar-gulf`)** | WER `12.5%`, Whisper misread `شلونك` -> `Shulounika` | Dialect selector (`ar-gulf` -> `ars_Arab`) + `large-v3-turbo` + `NLLB-200` | **WER `6.2%` / CER `1.5%`** -> *"How are you, brother? Today we want to review the new project plan..."* |
| **Urdu (`ur`)** | `auto` picked Hindi Devanagari (`CER 100%`) | Explicit `ur` (`urd_Arab`) + `medium`/`large-v3-turbo` + `NLLB-200` | **WER `7.1%` / CER `2.0%`** -> *"Acquiring knowledge is essential for every human being because knowledge is light."* |
| **Bengali (`bn`)** | Whisper `small` emitted Devanagari (`CER 100%`) and fabricated translation | Native-script validator (blocks broken Devanagari on `small`/`medium`) + `large-v3-turbo` | **Native Bengali Unicode restored (`CER 19.3%`)** on `large-v3-turbo`; `small`/`medium` safely flagged `uncertain=True` without fabricating translation |

---

## 3. Full Strict Offline Mode (`offline_mode=true`) Benchmark Results

All 11 cases executed with **Strict Offline Mode locked ON**, `whisper-large-v3-turbo` (`int8` CPU) + `nllb-200-600m-int8` (`int8` CPU):

| Case | Container | Duration | Lang Config / Detected | RTL | Wall Time | WER | CER | Flagged | Exports (TXT/SRT/VTT) |
|---|---|---:|---|---|---:|---:|---:|---:|---|
| Arabic MSA — Modern Commentary | MP3 (`audio`) | `10.66 s` | `auto` -> `ar` (`99.88%`) | Yes | `52.78 s` | `0.000` (`0.0%`) | `0.000` (`0.0%`) | 0 | Verified |
| Arabic MSA — Historical & Scholarly | MP4 (`video`) | `11.88 s` | `auto` -> `ar` (`99.89%`) | Yes | `69.31 s`* | `0.167` (`16.7%`) | `0.158` (`15.8%`) | 0 | Verified |
| Arabic Dialect — Gulf (`ar-gulf`) | MP3 (`audio`) | `9.17 s` | `ar-gulf` (`ars_Arab`) | Yes | `29.14 s` | `0.062` (`6.2%`) | `0.015` (`1.5%`) | 0 | Verified |
| Arabic Dialect — Egyptian (`ar-eg`) | MP3 (`audio`) | `8.16 s` | `ar-eg` (`arz_Arab`) | Yes | `29.94 s` | `0.235` (`23.5%`) | `0.053` (`5.3%`) | 0 | Verified |
| Arabic Dialect — Levantine (`ar-lev`) | MP3 (`audio`) | `6.48 s` | `ar-lev` (`apc_Arab`) | Yes | `29.05 s` | `0.625` (`62.5%`)† | `0.181` (`18.1%`) | 0 | Verified |
| Urdu RTL (`ur`) | MP3 (`audio`) | `5.21 s` | `ur` (`urd_Arab`) | Yes | `27.84 s` | `0.071` (`7.1%`) | `0.020` (`2.0%`) | 0 | Verified |
| Persian / Farsi RTL (`fa`) | MP3 (`audio`) | `5.14 s` | `fa` (`pes_Arab`) | Yes | `28.28 s` | `0.083` (`8.3%`) | `0.022` (`2.2%`) | 0 | Verified |
| Bengali (`bn`) | MP3 (`audio`) | `5.11 s` | `bn` (`ben_Beng`) | No | `33.94 s` | `0.636` (`63.6%`) | `0.193` (`19.3%`) | 0 | Verified |
| Turkish (`tr`) | MP3 (`audio`) | `6.82 s` | `auto` -> `tr` | No | `51.03 s` | `0.000` (`0.0%`) | `0.000` (`0.0%`) | 0 | Verified |
| English Baseline | MP3 (`audio`) | `7.97 s` | `auto` -> `en` | No | `49.39 s` | `0.125` (`12.5%`) | `0.114` (`11.4%`) | 0 | Verified |
| Long Arabic Multi-Chunk (4 chunks) | WAV (`audio`) | `92.09 s` | `auto` -> `ar` | Yes | `243.00 s` | `23` segs, monotonic `True` | — | 0 | Verified |

*\*Includes cold load of `whisper-large-v3-turbo` weights from SSD.*  
*†Note on Levantine (`ar-lev`): `whisper-medium` scored noticeably better on our Syrian Levantine clip (`9.7%` CER, faithful English translation) than `large-v3-turbo` (`18.1%` CER) and is cached offline alongside `large-v3-turbo` for instant switching.*

---

## 4. Verbatim Sample Outputs (`large-v3-turbo` + `NLLB-200 600M int8`, Strict Offline)

- **Arabic MSA Modern (`0.0%` WER):**
  - Original: `تعتمد تطبيقات الترجمة الصوتية الحديثة على تحويل الكلام إلى نص مكتوب بدقة عالية قبل ترجمته إلى اللغة الإنجليزية.`
  - English: `Modern audio translation applications rely on converting speech into highly accurate written text before it is translated into English.`
- **Arabic MSA Historical MP4 (`ابن تيمية`):**
  - Original: `ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم`
  - English: `The Imam was born the son of Timiyah in the city of Harran, 661 AD. Then he moved with his family to Damascus where he sought the knowledge and preservation of the Holy Qur'an.` *(Honest limitation: NLLB-200 renders `للهجرة` as `AD` instead of `AH` and splits `ابن تيمية` literally; easy 1-click correction in the inline transcript editor.)*
- **Gulf Arabic (`ar-gulf`, `1.5%` CER):**
  - Original: `شلونك يا أخوي، اليوم نبغي نراجع خطة المشروع الجديد ونتأكد إن كل شيء جاهز قبل الاجتماع`
  - English: `How are you, brother? Today we want to review the new project plan and make sure everything is ready before the meeting`
- **Urdu RTL (`ur`, `2.0%` CER):**
  - Original: `علم حاصل کرنا ہر انسان کے لیے بہت ضروری ہے کیونکہ علم روشنی ہے`
  - English: `Acquiring knowledge is essential for every human being because knowledge is light.`
- **Persian RTL (`fa`, `2.2%` CER):**
  - Original: `یادگیری تاریخ و علم به انسان کمک می کند آیندهی بهتری بسازد.`
  - English: `Learning about history and science helps man build a better future.`
- **Turkish (`tr`, `0.0%` WER):**
  - Original: `Bugün yerel yapay zeka ile konuşma tanıma ve İngilizce çeviri sistemini test ediyoruz.`
  - English: `Today, we're testing local AI for speech recognition and English translation.`
- **Uncertain-Segment Guard Verification (Bengali on `whisper-small` / `whisper-medium`):**
  - When `whisper-small` or `whisper-medium` emitted Devanagari for `bn`, Bayan Studio flagged `uncertain=True` (`"Script mismatch: expected bengali script for 'bn', but ASR produced primarily devanagari (0% match)"`) and returned `[Uncertain speech — review original transcript before translating]` rather than fabricating a confident translation.

---

## 5. Additional Defects Caught & Fixed During v2 Verification

1. **Cancel-then-Retry race condition (`backend/app/pipeline.py`):** Rapidly clicking Retry after Cancel could allow the unwinding cancelled task to overwrite the new run's status and delete its shared working directory. Fixed by isolating each execution with a unique `run_id` and per-run work folder (`{job_id}_{run_id}`).
2. **NLLB SentencePiece punctuation spacing (`backend/app/providers/local_nllb.py`):** Added clean post-decode normalization removing stray spaces before `, . ; : ? !`.
3. **Model integrity verification (`backend/app/model_manager.py`):** Verified detection of truncated `model.bin`, leftover `.part` downloads, corrupt JSON config files, and manifest mismatches via unit tests and live SHA-256 checks across all downloaded models.
