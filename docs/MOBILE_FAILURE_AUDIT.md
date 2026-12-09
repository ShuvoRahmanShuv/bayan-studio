# Bayan Studio v5.2 — Mobile & 4 GB Android Failure Audit

**Date:** 2026-12-09  
**Target Device Class:** 3 GB – 6 GB Android phones (specifically Samsung Galaxy A24, 4 GB RAM, Android 14 / One UI)  
**Audited Builds:** Production `https://bayan-studio.pages.dev/` (v5.1.1) and installed Android APK `com.bayanstudio.app` (`versionCode 510`, v5.1.0)

---

## 1. Executive Summary of Root Causes

Real browser profiling across 3 GB / 4 GB / 6 GB / 8 GB / 16 GB profiles, live 4 GB Android emulator `adb logcat` + `dumpsys meminfo`, and full source inspection of `frontend/src/engine/` proved that **idle page loading is NOT what kills the mobile app** (`0.62–1.06 MB` JS heap at rest). Crashes, tab kills (`Aw, Snap!`), and extreme slowness happen **the moment a user uploads a video, triggers AI processing, or exports an MP4** due to **seven compounding memory and architecture defects**:

| # | Defect Location | Measured / Calculated RAM Impact on 4 GB Phone | Failure Mode |
|---|---|---|---|
| 1 | `frontend/src/workers/aiWorker.ts:46, 185` (`pipelineCache` never disposes models; auto-upgrades to NLLB-200) | **`1,124 MB`** even in Lightweight Mode (`whisper-tiny` 521 MB + `opus-mt` 603 MB held simultaneously); **`3,420–4,061 MB`** whenever `nllb-200-600m-int8` (2,899 MB) loads for non-Arabic/dialect pairs | Instant WebAssembly OOM (`RangeError: WebAssembly.Memory()`) or Android `lmkd` SIGKILL of Chrome tab / WebView `sandboxed_process0` |
| 2 | `frontend/src/engine/browserBackend.ts:139-158` (`extract16kMonoPcm`) | **`2×` full video size** (`file.arrayBuffer()` + `arrBuf.slice(0)`) + uncompressed 48 kHz stereo Float32 `AudioBuffer` (~115 MB per 5 min) + `OfflineAudioContext` buffer = **`300–650 MB` spike** | Tab crash before AI even starts on 100+ MB phone camera videos |
| 3 | `frontend/src/engine/videoBurnIn.ts:371-385, 478-612` (`ArrayBufferTarget` + `decodeAudioSafe`) | Re-allocates **`2×` full input video** + holds **entire encoded output MP4** in JS RAM (`fastStart: "in-memory"` doubles finalization peak) | OOM crash during MP4 export on 3–4 GB devices |
| 4 | `frontend/src/engine/videoBurnIn.ts:532` (frame-by-frame `video.currentTime = t` seeking) | 24 keyframe seeks/second (`4,320` seeks for a 3-min video) through Android WebView MediaCodec | **10×–30× slower than real-time**, UI freezes, severe thermal throttling |
| 5 | `frontend/src/engine/storageIdb.ts:122, 177` + `browserBackend.ts:62-63` | Duplicates full source & exported MP4 blobs inside IndexedDB + never revokes stale `URL.createObjectURL()` handles across projects | Persistent storage bloat & gradual WebView RSS leak |
| 6 | `mobile/android/app/build.gradle` (pure WebView shell, zero native media pipeline) | 100% of audio demux, AI inference, and video encoding trapped inside WebView's constrained sandbox process | Cannot use native `MediaExtractor`, `MediaCodec`, or AndroidX `Media3 Transformer` hardware pipelines |
| 7 | `frontend/src/landing.ts:9` (Android APK loads `/` marketing page first, then JS-redirects to `/studio/`) | Added unnecessary marketing HTML/CSS/poster parse before redirecting (`11.18 s` cold start on 4 GB emulator) | Slow cold startup on low-end phones |

---

## 2. Measured Baseline Telemetry

### A. Chrome Constrained-Memory Profiles (`audit_mobile_memory.py` — Idle Page Load)

| Profile | Route | JS Heap Used / Total | DOM Nodes | Console Errors | Notes |
|---|---|---:|---:|---:|---|
| `android_3gb_constrained` (256 MB V8 cap) | `/` | `0.62 MB / 1.50 MB` | `2,896` | `0` | Idle shell safe; fails on video/WASM allocation |
| `android_3gb_constrained` (256 MB V8 cap) | `/studio/` | `1.06 MB / 2.25 MB` | `2,782` | `0` | Idle shell safe; local Whisper Tiny (`521 MB`) exceeds V8/WASM cap |
| `android_4gb_galaxy_a24` (384 MB V8 cap) | `/` | `0.62 MB / 1.50 MB` | `2,896` | `0` | Same root cause: video upload + ONNX WASM crashes tab |
| `android_4gb_galaxy_a24` (384 MB V8 cap) | `/studio/` | `1.05 MB / 2.25 MB` | `2,778` | `0` | Local `tiny` + `opus-mt` (`1,124 MB`) crashes Chrome tab |
| `android_6gb_midrange` (512 MB V8 cap) | `/studio/` | `1.06 MB / 2.25 MB` | `2,777` | `0` | `small` (`1,162 MB`) + `nllb` (`2,899 MB`) crashes tab |
| `android_8gb_flagship` (768 MB V8 cap) | `/studio/` | `1.05 MB / 2.25 MB` | `2,777` | `0` | Borderline on `tiny`, fails on `nllb-200` |
| `desktop_16gb_laptop` (2048 MB V8 cap) | `/studio/` | `1.05 MB / 2.25 MB` | `2,777` | `0` | Desktop safely runs local ONNX when user opts in |

### B. Real 4 GB Android Emulator Baseline (`Pixel_7`, `MemTotal: 4,006,180 kB`, v5.1.0 APK)

- **Cold Launch Time (`am start -W`):** `11,177 ms` (`11.18 s`) — caused by loading `/` marketing shell before JS redirect to `/studio/`.
- **Idle Main Process Memory (`dumpsys meminfo com.bayanstudio.app`):**
  - `TOTAL PSS`: `75.3 MB` (`Native Heap: 19.1 MB`, `Dalvik Heap: 2.4 MB`, `Private Other: 10.8 MB`)
  - `TOTAL RSS`: `249.2 MB` (`WebViews: 1`)
  - Plus separate `com.google.android.webview:sandboxed_process0` renderer process.
- **Observed Logcat Findings:**
  - `E/chromium: Simple Cache Backend: wrong file structure on disk` (WebView cache corruption after hard process kills).
  - High minor/major page faults during cold start (`8,365 minor / 494 major`) and GC pauses (`670 ms`).
  - Attempting local ONNX Whisper + Translation inside `sandboxed_process0` pushes combined memory well past Android's `lmkd` kill threshold on a 4 GB phone (where real One UI phones have only ~1.0–1.5 GB free RAM after system services).

---

## 3. Architectural Fix Requirements Derived From Audit

1. **Zero local AI models on 3 GB–6 GB mobile devices:** Route transcription and translation through a secure Cloudflare Worker API gateway (`bayan-studio-api`) backed by Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo` + `@cf/meta/llama-4-scout-17b-16e-instruct`), keeping phone AI RAM at **`0 MB`**. Preserve local ONNX strictly as an opt-in desktop mode (`>= 8 GB` RAM non-mobile).
2. **Native Android media pipeline (`BayanMediaPlugin`):** Replace WebView `file.arrayBuffer()` + `decodeAudioData()` + `videoBurnIn.ts` with native Android **Photo Picker / ContentResolver streaming**, **`MediaExtractor` + `MediaCodec` chunked audio extraction to disk** (`<= 60s` M4A/AAC mono chunks, ~300–500 KB each), and **AndroidX Media3 Transformer** hardware-accelerated MP4 export with styled Canvas/Bitmap subtitle overlays (`OverlayEffect` + `BitmapOverlay`, full Android HarfBuzz Arabic RTL shaping, `720p` low-memory default on `<= 4 GB` devices, zero JS heap buffering).
3. **Lightweight Mobile Web / PWA audio path:** Avoid double-copy `arrBuf.slice(0)`, encode compact 16 kHz mono WAV/compressed chunks (`<= 60s`) for Cloud AI upload, dispose `AudioBuffer` references immediately after chunking, cap mobile WebCodecs export to `720p` with clear memory guardrails, and guide mobile browser users cleanly to the native Android APK for long/high-res exports while preserving their edited project & subtitles.
4. **Eliminate APK boot redirect:** Point Capacitor directly to `/studio/index.html` (or boot straight into Studio) to slash cold startup time on 4 GB phones.
