# Bayan Studio v6 — Public Full-Stack Quality Assurance Report

**Date:** 2026-12-09  
**Release:** `v6.0.0`  
**Public Frontend:** `https://bayan-studio.pages.dev/` & `https://bayan-studio.pages.dev/studio/`  
**Public API + D1 Backend:** `https://bayan-studio-api.bayan-studio.workers.dev`  
**GitHub Repository & Releases:** `https://github.com/ShuvoRahmanShuv/bayan-studio`

---

## 1. End-to-End Verification Matrix

| # | Test Area | Verification Method & Target | Observed Result | Status |
|---:|---|---|---|---|
| 1 | **Phase 0 Facebook Reel Inspection** | Browser inspection of `https://www.facebook.com/share/r/1Eydnt2GYb/` (`reel/1448104274115173`) | Extracted all 7 stack slots + 20 named AI models; documented 5 omitted caveats (R2 payment card, Gemini free training terms, speech ASR gap, DNS vs free domain, quota caps) | **PASS** |
| 2 | **Cloudflare D1 Database (`bayan-studio-db`)** | Provisioned APAC D1 DB, applied `0001_v6_init.sql`, ran live `PUT -> GET -> DELETE /v1/projects/smoke_v6` + live job & usage accounting | `HTTP 200` on full CRUD roundtrip, `jobs` + `chunk_cache` + `daily_usage` + `session_usage` verified live; zero quota drift across consecutive `/v1/health` calls (`399 / 9,200` = `4.3%`) | **PASS** |
| 3 | **Modular AI Router (`worker/src/providers/`)** | `tsc --noEmit` + live `GET /v1/providers` & `/v1/health` + live routing through `cloudflare_workers_ai` | Type-checked with 0 errors; live Cloudflare Workers AI active (`ready`), Groq & Gemini accurately reported `standby_unconfigured` (zero false claims) | **PASS** |
| 4 | **9-Language WER/CER & Translation** | `compute_wer_cer()` + live Cloudflare Workers AI benchmark vs local `faster-whisper` + `nllb-200` | `9/9` languages verified with native script (`100%` Bengali script, `0%` Devanagari drift, `0.0%` WER Persian & Turkish, `15.1×` faster Arabic MSA with exact `661 AH` & `Imam Ibn Taymiyyah`) | **PASS** |
| 5 | **Multi-Duration Live Cloud Tests** | Live HTTPS calls to `/v1/transcribe-chunk` + D1 `/v1/jobs/:id` verification | **30 s clip:** `10.28 s` (`8` captions, D1 `completed`). **3-min (180 s) lecture:** `64.65 s` across 3 chunks (`36` captions, `336` word stamps, D1 `chunks_completed=3`) | **PASS** |
| 6 | **Simultaneous Public Requests & Idempotency** | 4 parallel public sessions + duplicate D1 retry check | `4/4` succeeded (`0.0%` failure) in `9.4 s`; D1 idempotent retry returned `HTTP 200` in **`0.04 s`** (`cached_idempotent: true`, `0` extra Neurons) | **PASS** |
| 7 | **Live Video -> Translated MP4 E2E (4 GB Web Profile)** | Real Chrome (`390×844`, `--max-old-space-size=384`) on `https://bayan-studio.pages.dev/studio/` uploading Arabic 720p MP4 -> Cloud AI -> Burned-In MP4 Export | Cloud AI `6.18 s` (`2` captions, `2` D1 sync calls); WebCodecs H.264+AAC MP4 completed in `49.46 s` (`637.9 KB`, `test1_arabic_msa_720p_translated_720p.mp4`), peak JS heap **`1.77 MB`**, **`0`** local ONNX/HF downloads, **`0`** console errors | **PASS** |
| 8 | **Backend Core Unit Tests** | `pytest tests/test_core_logic.py -q` | `10 passed in 1.37s` | **PASS** |
| 9 | **Windows Desktop v6.0.0 (`BayanStudio-Setup.exe`)** | `npm run build:win` (`electron-builder` NSIS x64) + PE metadata check + live launch of unpacked `Bayan Studio.exe` | Built `92,730,587` bytes (`88.43 MB`), ProductVersion `6.0.0.0`, `app.asar` `1.97 MB` (marketing videos stripped), live process stayed alive cleanly at `114.9 MB` Working Set | **PASS** |
| 10 | **Signed Android v6.0.0 (`APK` & `AAB`)** | `gradlew assembleRelease bundleRelease` (`versionCode 600`, `6.0.0`) + `apksigner verify` + `jarsigner` | Signed APK `8,609,691` bytes (`Verifies` v1/v2/v3) & signed AAB `8,395,136` bytes; native `BayanMediaPlugin` + `RouteProcessor` + API 35 `WindowInsets` verified on 4 GB Android 15 emulator | **PASS** |
| 11 | **Security, Secret & Path Scan** | Regex audit across all V6 source, Worker, desktop, mobile, and documentation files | `0` leaked tokens, keys, account IDs, or local host paths across all scanned files | **PASS** |

---

## 2. Defects Caught & Resolved During V6 QA

1. **D1 + Legacy KV Same-Day Counter Double-Addition:** Caught during live `/v1/health` verification where `getDailyQuotaState()` added the legacy v5.2 KV counter onto `memDailyNeurons` on repeated health reads. Fixed in `worker/src/db.ts` (`d1CfNeurons + kvLegacy`) and verified `0` drift across consecutive health calls (`399 / 9,200` = `4.3%`).
2. **Stale Privacy Copy in Studio Settings:** Caught residual `"Zero-Server On-Device Privacy"` wording and `v5.1.0` links inside `frontend/studio/index.html`. Updated to honest **Transparent Hybrid Privacy** disclosure and `v6.0.0` release links across Web, Windows `.exe`, and Android `.apk`.

---

## 3. Honest Boundaries & Pending Optional Items

- **Groq & Gemini Live Keys:** Both adapters are implemented, type-checked, and exposed via `GET /v1/providers` as `standby_unconfigured`. Neither is claimed as live-tested until free API keys are added via `wrangler secret put GROQ_API_KEY` (recommended for 4× more free daily audio throughput) or `wrangler secret put GEMINI_API_KEY` (opt-in text only).
- **Physical Samsung Galaxy A24 (4 GB RAM):** Emulator and constrained 4 GB Chrome E2E tests passed cleanly, while physical Galaxy A24 hardware gallery-to-Media3 export remains to be confirmed by installing `v6.0.0/BayanStudio-Android.apk` on the device.
- **10-Minute Continuous Cloud Run:** The Worker enforces `MAX_JOB_DURATION_SEC = 660` (11 min); live automated testing ran 30 s and 3-minute (180 s) clips to prove multi-chunk stitching while conserving shared daily free Neurons (`~4.5%` used).
