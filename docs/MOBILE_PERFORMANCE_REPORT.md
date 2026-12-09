# Bayan Studio v5.2 — Mobile Performance Report (Before vs After)

**Date:** 2026-12-09  
**Primary Target Tier:** Ordinary 3 GB – 6 GB RAM Android smartphones (reference target: Samsung Galaxy A24, 4 GB RAM)  
**Comparison Scope:** Bayan Studio v5.1 (on-device ONNX WebAssembly + pure WebView media) vs Bayan Studio v5.2 (Cloud AI Gateway + Native Android Media3)

---

## 1. Before vs After Benchmark Summary

| Metric | v5.1 Baseline (Local ONNX + Pure WebView) | v5.2 Mobile-First (Cloud AI + Native Media3) | Improvement / Delta |
|---|---|---|---|
| **On-Device AI Model RAM (4 GB Phone)** | **`1,124 MB`** (`whisper-tiny` + `opus-mt`) to **`3,420–4,061 MB`** (with `nllb-200`) -> **OOM Crash** | **`0 MB`** (0 Hugging Face / ONNX / `aiWorker` requests) | **`-100%` AI RAM on phones** |
| **Pre-AI Audio Extraction Heap Spike** | `2×` video size + 48 kHz Float32 PCM (`300–650 MB` spike) | Native `MediaExtractor` (`0 MB` JS heap) / Mobile web chunked WAV (`1.41–1.75 MB` peak JS heap) | **`> 99%` JS heap reduction** |
| **Android APK Cold Start (4 GB Emulator)** | **`11,177 ms`** (`11.18 s`, loaded `/` marketing shell first) | **`5,621–6,382 ms`** (`5.62–6.38 s`, direct `/studio/index.html` via `RouteProcessor`) | **`-42.9%` to `-49.7%` faster** |
| **Android APK Main + WebView PSS (Idle Ready)** | `75.3 MB` main + spikes past `lmkd` threshold on upload | **`96.7 MB`** main (`98,993 KB`) + **`90.5 MB`** WebView renderer (`92,644 KB`) = **`~187 MB` total PSS** | Stable within 4 GB RAM budget; zero `lmkd` kills |
| **12 s Arabic MSA Video E2E (4 GB Web Profile)** | Crashed or stalled initializing WASM weights | **`7.56 s`** end-to-end (`2` timed captions, **`1.75 MB`** peak JS heap) | Works reliably on 4 GB profile |
| **92 s Multi-Chunk Arabic Lecture E2E (4 GB Web Profile)** | Crashed on WASM + PCM memory allocation | **`48.64 s`** across 2 chunks (`0–60 s`, `60–92 s`), **`28` timed captions**, **`1.41 MB`** peak JS heap | Stable multi-chunk streaming |
| **Arabic Dialect & Scholarly Accuracy** | Local `whisper-tiny`/`base` + `opus-mt`/`nllb` (weak Egyptian/Gulf dialects, Hindi/Devanagari drift) | `@cf/openai/whisper-large-v3-turbo` + `@cf/meta/llama-4-scout-17b-16e-instruct` (9/9 languages verified) | Major accuracy + speed upgrade |
| **Android Subtitle Export Engine** | WebView `video.currentTime` frame-by-frame seeking (`24` seeks/s) + in-memory `ArrayBufferTarget` MP4 | Native AndroidX **Media3 `1.5.1` Transformer** (`video/avc` hardware encoder + `OverlayEffect` HarfBuzz RTL, direct disk streaming, 720p default on `<= 4 GB` phones) | Hardware-accelerated, zero full-video JS RAM buffering |
| **Signed Release APK Size** | `8.2 MB` (marketing media stripped) | **`8.21 MB`** (`8,609,691` bytes, including full Media3 Transformer + `BayanMediaPlugin`) | Lightweight install (~8 MB) |

---

## 2. Live Mobile Web End-to-End Profiling (`https://bayan-studio.pages.dev/studio/`)

Tested via automated Chrome DevTools Protocol (`verify_v52_e2e.py`) configured as a **4 GB Samsung Galaxy A24** (`390×844`, `deviceScaleFactor: 2`, `navigator.deviceMemory = 4`, V8 heap cap `--max-old-space-size=384`):

| Test Clip | Duration / Size | Chunks | Total Processing Time | Captions Generated | Peak JS Heap Used / Total | Local Model / ONNX Requests | Console Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| `test1_arabic_msa_720p.mp4` | `12 s` / `0.19 MB` | `1` | **`7.56 s`** | `2` | **`1.75 MB / 4.25 MB`** | **`0`** | **`0`** |
| `test4_long_arabic_92s_720p.mp4` | `92 s` / `0.94 MB` | `2` (`0–60 s`, `60–92 s`) | **`48.64 s`** | `28` | **`1.41 MB / 2.75 MB`** | **`0`** | **`0`** |

Initial Studio state verified on the 4 GB profile:
- Health pill: `CLOUD AI READY · 0 MB Device RAM · Free quota 0.3% used`
- Engine pill: `Cloud AI (Whisper Large v3 Turbo · 0 MB Model RAM)`
- Export resolution guardrail: automatically defaulted to **`720p`** (`<= 4 GB` low-memory tier)
- Cloud privacy disclosure banner visible prior to upload (zero silent uploads)

---

## 3. 4 GB Android Emulator Measurements (`Pixel_7`, Android 15 / API 35, `MemTotal: 4,006,180 kB`)

| Check | Measured Result |
|---|---|
| Package & Version | `com.bayanstudio.app` `5.2.0` (`versionCode 520`), `apksigner verify`: `Verifies` (v1, v2, v3) |
| Cold Start (`am start -W`) | `5,621 ms` – `6,382 ms` (vs `11,177 ms` on v5.1.0) |
| Native Bridge Activation | Confirmed visually on launch screen: `Cloud AI + Native Android Media3 (4 GB RAM)` |
| Main Process Memory (`dumpsys meminfo`) | `98,993 KB` PSS (`96.7 MB`), `257,504 KB` RSS (`251.5 MB`), `19.2 MB` Native Heap, `2.6 MB` Dalvik Heap |
| WebView Renderer (`sandboxed_process0`) | `92,644 KB` PSS (`90.5 MB`), `211,456 KB` RSS (`206.5 MB`), `1.5 MB` Native Heap |
| Rotation Stress (`portrait -> landscape -> portrait`) | Single PID preserved (`8068 -> 8068 -> 8068`), zero restarts, zero crashes |
| Background / Foreground Resume (`KEYCODE_HOME` -> relaunch) | `LaunchState: HOT`, `WaitTime: 1,121 ms`, same PID (`8068`), zero crashes |
| `logcat` Stability Audit | `0` `FATAL EXCEPTION`, `0` `OutOfMemoryError`, `0` `lowmemorykiller` kills |

---

## 4. Desktop Compatibility Preserved

Desktop users (`>= 8 GB` RAM, non-mobile viewport/UA) retain full access to both engines:
- **Cloud AI** for instant zero-download captioning with Whisper Large v3 Turbo + Llama 4 Scout.
- **Local On-Device AI (Offline)** as an opt-in mode in Settings -> AI Engine, upgraded in v5.2 so `frontend/src/workers/aiWorker.ts` explicitly disposes Whisper pipelines before loading translation weights (preventing dual-model RAM spikes even on 8 GB laptops).
