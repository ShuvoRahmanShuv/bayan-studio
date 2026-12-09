# Bayan Studio v5.2 — Mobile Quality Assurance & Verification Report

**Date:** 2026-12-09  
**Scope:** Live Cloudflare Worker Gateway, Live Cloudflare Pages Mobile Web/PWA, Signed Android APK (`v5.2.0`, `versionCode 520`) on 4 GB Emulator, and Physical Device Verification Status

---

## 1. Test Environment Transparency

Every result below strictly separates **actually observed automated/emulator runs** from **untested physical hardware checks**:

| Environment | Tested in This Session? | Notes |
|---|:---:|---|
| Live Cloudflare Worker (`bayan-studio-api.bayan-studio.workers.dev`) | **YES** | Verified live over HTTPS with real multilingual audio fixtures and idempotent retry |
| Live Mobile Web / PWA (`https://bayan-studio.pages.dev/studio/`) | **YES** | Verified in real Chrome constrained to `384 MB` V8 heap (`4 GB` Galaxy A24 profile, `390×844`) |
| 4 GB Android 15 Emulator (`Pixel_7`, `MemTotal: 4,006,180 kB`) | **YES** | Verified signed release `BayanStudio-Android.apk` installation, direct Studio boot, `BayanMediaPlugin` RAM detection, UI insets, rotation, bg/fg resume, `meminfo`, and `logcat` |
| Physical Samsung Galaxy A24 (4 GB RAM, One UI) | **PENDING USER TEST** | Physical phone was not attached over USB/ADB during this build session; Section 4 provides the exact 1-minute verification checklist after installing `v5.2.0` |

---

## 2. Verified Checks Matrix

| # | Area | Verification Case | Observed Result | Status |
|---:|---|---|---|---|
| 1 | **Cloud AI Gateway** | `GET /v1/health` over public HTTPS | `HTTP 200`, ZDR policy confirmed, `whisper-large-v3-turbo` + `llama-4-scout-17b` active | **PASS** |
| 2 | **Cloud AI ASR + Translation** | 9-language benchmark (Arabic MSA, Egyptian, Gulf, Levantine, Urdu, Persian, Bengali, Turkish, English) | `9/9` returned native-script transcript + `words[]` timestamps + natural contextual English (`0.68 s – 4.93 s`) | **PASS** |
| 3 | **Idempotent Retry** | Repeat `POST /v1/transcribe-chunk` with identical `X-Bayan-Job-Id` | Returned `HTTP 200` with `cached_idempotent: true` and `0` extra Neurons spent | **PASS** |
| 4 | **Zero Local AI on Mobile** | Load `/studio/` on 4 GB profile and run 2 videos | `0` requests to `huggingface.co`, `onnxruntime`, or `aiWorker.js` (`0 MB` local model RAM) | **PASS** |
| 5 | **Short Video E2E (Web)** | Upload 12 s Arabic MSA 720p MP4 on live site (4 GB profile) | Completed in `7.56 s`, `2` captions rendered, peak JS heap `1.75 MB`, `0` console errors | **PASS** |
| 6 | **Multi-Chunk Video E2E (Web)** | Upload 92 s Arabic lecture 720p MP4 on live site (4 GB profile) | Split into 2 chunks (`0–60 s`, `60–92 s`), `28` synchronized captions in `48.64 s`, peak JS heap `1.41 MB` | **PASS** |
| 7 | **Android Release Signing** | `apksigner verify --verbose` on `BayanStudio-Android.apk` | `Verifies` (v1, v2, v3 schemes); signed `BayanStudio-Android.aab` (`8.01 MB`) verified | **PASS** |
| 8 | **Android Direct Studio Boot** | Cold install & launch on 4 GB Android 15 emulator | Direct `/studio/index.html` load via `MainActivity` `RouteProcessor` (`5.62–6.38 s`, `-43%` vs v5.1.0); zero blank screen | **PASS** |
| 9 | **Native Java Plugin Bridge** | Verify `BayanMediaPlugin` registration & `getDeviceMemoryInfo()` | UI displayed live native badge `Cloud AI + Native Android Media3 (4 GB RAM)` and low-RAM `720p` guardrail | **PASS** |
| 10 | **Android 15 System Insets** | Visual screenshot check on API 35 edge-to-edge display | Caught top-right status bar overlap on first render; added `WindowInsetsCompat` padding in `MainActivity.java` and rebuilt | **FIXED & RE-VERIFIED** |
| 11 | **Rotation & Lifecycle** | Portrait -> Landscape -> Portrait + Home -> Resume on emulator | Single PID preserved across all transitions (`LaunchState: HOT`, `0` crashes, `0` OOM/FATAL in `logcat`) | **PASS** |
| 12 | **Secret & Local Path Audit** | Regex scan across staged files (API tokens, OAuth prefixes, account IDs, and local user paths) | Verified `0` leaked credentials or local machine paths before commit | **PASS** |

---

## 3. Defects Caught & Fixed During QA

1. **Cloudflare Workers AI Auto-Parsed JSON Response:** `@cf/meta/llama-4-scout-17b-16e-instruct` returned an already-parsed JSON array instead of a string in Workers AI runtime, which initially triggered fallback to `m2m100-1.2b`. Fixed in `worker/src/index.ts` and verified live (`"translation_model": "@cf/meta/llama-4-scout-17b-16e-instruct"`).
2. **Capacitor `html5mode` Blank Screen Loop on Android:** Visual inspection of the first v5.2 emulator screenshot caught an infinite redirect loop caused by Capacitor routing `/studio/` (no `.html` extension) back to root `index.html`. Fixed via native Capacitor `RouteProcessor` in `MainActivity.java`, `/studio/index.html` fallback links, and skipping Service Worker registration inside native WebView (`frontend/src/pwa.ts`).
3. **Android 15 Edge-to-Edge Status Bar Overlap:** Visual inspection of the rendered Studio screenshot on API 35 caught the top status bar overlapping the `CLOUD·HW` badge. Fixed with `ViewCompat.setOnApplyWindowInsetsListener` (`systemBars | displayCutout`) in `MainActivity.java`.

---

## 4. Physical Samsung Galaxy A24 (4 GB RAM) Verification Checklist

Because the physical Samsung Galaxy A24 was not connected to this workstation during build verification, run these 5 quick checks right after installing `BayanStudio-Android.apk` (`v5.2.0`):

1. **Cold Launch & Native Detection:** Open **Bayan Studio** -> confirm it opens straight into Studio (no landing page delay), displays **`Cloud AI + Native Android Media3 (4 GB RAM)`**, and shows clean spacing below the status bar / camera notch.
2. **Import & Cloud AI Captioning:** Tap the upload area, pick a 15–60 s Arabic or Bengali MP4 from Gallery, accept the Cloud AI audio-only disclosure, and tap **Generate Captions** -> confirm smooth chunk upload and bilingual/English subtitles with zero lag or freeze.
3. **Caption Editing & Styling:** Edit a translated line and switch between **Translated Only**, **Original**, and **Bilingual** presets -> confirm crisp RTL Arabic shaping in preview.
4. **Native Media3 Hardware MP4 Export:** Export at the default **720p** setting -> confirm live hardware export progress (`0% -> 100%`), saved MP4 under `Movies/BayanStudio/`, crisp Arabic/English burned-in subtitles, and native **Share** sheet delivery.
5. **Mobile Chrome Browser Check:** Open `https://bayan-studio.pages.dev/studio/` in Chrome on the Galaxy A24 and run a short Arabic clip -> confirm zero tab crashes (`Aw, Snap!`) and zero local model downloads.
