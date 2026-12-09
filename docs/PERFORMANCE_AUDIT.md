# Bayan Studio v5 — Performance & Responsiveness Audit

**Target Hardware Profile:** HP EliteBook 840 G6 (Intel Core i5-8265U, 16 GB RAM, Intel UHD 620, Windows 11) + modern desktop/mobile browsers (WebGPU & WASM CPU fallback).  
**Production Origin:** `https://bayan-studio.pages.dev/` (Cloudflare Pages Free — `$0/month`).  
**Measurement Date:** December 9, 2026.

---

## 1. Root Bottlenecks Identified in Bayan Studio v4

1. **Single-Bundle Monolith on `/`:** Visitors arriving at `/` downloaded the entire Studio application (`156.07 kB` raw / `45.79 kB` gzip JS), IndexedDB storage engine, live canvas overlay engine, and `mp4-muxer` (`42.00 kB`) before seeing any product information.
2. **Aggressive First-Run Default (`1.4 GB`):** `detectDeviceCapabilities()` previously auto-selected `high_accuracy` (`Whisper Large v3 Turbo` ~540 MB + `NLLB-200 600M` ~870 MB = `~1.4 GB`) on desktop WebGPU browsers, creating multi-minute first-run wait times before a new user could subtitle their first clip.
3. **Eager `mp4-muxer` Loading:** Static top-level import of `videoBurnIn.ts` parsed `mp4-muxer` during initial Studio startup even when the user had not uploaded or rendered a video yet.
4. **Main-Thread Starvation During Client-Side MP4 Burn-In:** Tight frame-encoding and audio-chunk loops in `videoBurnIn.ts` yielded only when `videoEncoder.encodeQueueSize > 8`, causing momentary UI stalls on laptops and mobile browsers when clicking Cancel.
5. **Uncancellable Downloads & Silent Partial Caches:** Users could not abort an in-flight Hugging Face ONNX model download once started, and an interrupted download left partial files in `transformers-cache` without surfacing a `corrupted` repair state.
6. **Stale HTML on Deployments:** The v4 Service Worker served HTML navigation requests cache-first, causing returning users after a fresh deploy to hit stale hashed JS references until a second refresh.
7. **Asynchronous Progress Write Race:** Unserialized `idbSaveJob` writes in `runOnDevicePipeline()` allowed an in-flight `job_stage` write to land briefly after `job_done`.

---

## 2. Concrete v5 Optimizations Implemented

| Area | Change Implemented | File(s) |
|---|---|---|
| **Route & Bundle Splitting** | Multi-entry Vite build (`/` -> `landing.ts`, `/studio/` -> `main.ts`) with shared `theme.ts` chunk. Zero AI Worker, IndexedDB, or `mp4-muxer` code loaded on `/`. | `frontend/vite.config.ts`, `frontend/index.html`, `frontend/studio/index.html` |
| **Lazy MP4 Renderer** | Converted `videoBurnIn.ts` (`mp4-muxer`, `42.00 kB`) to dynamic `await import("./videoBurnIn")` triggered only when rendering an MP4. | `frontend/src/engine/browserBackend.ts` |
| **Sensible First-Run Tier Default** | Desktops & modern phones now default to **Balanced** (`~352 MB`: Whisper Small + Opus-MT Ar→En); `<= 4 GB` mobile defaults to **Lightweight** (`~154 MB`). **High Accuracy** (`~1.4 GB`) remains 1-click opt-in. | `frontend/src/engine/modelCatalog.ts` |
| **Transparent Pre-Download Notice** | Live size calculator (`estimateDownloadSummary`) displays exact pending MB before clicking Generate, or confirms `0 MB / Cached Offline`. | `frontend/src/engine/modelCatalog.ts`, `frontend/src/main.ts` |
| **Corrupted Cache Detection & Cancel** | `inspectCachedModelBytes()` verifies `config.json`, `>= 2` `.onnx` shards, non-zero file sizes, and `> 5 MB` payload to flag interrupted downloads as `corrupted`. Added real `browserCancelModelDownload()` that terminates the worker and purges partial shards. | `frontend/src/engine/modelCatalog.ts`, `frontend/src/engine/browserBackend.ts`, `frontend/src/api.ts`, `frontend/src/main.ts` |
| **Main-Thread Yielding + Opacity Fix** | Added periodic `setTimeout(0)` event-loop yields every 4 video frames and 64 audio chunks inside WebCodecs burn-in; fixed `bg_opacity` normalization (`0..100` vs `0..1`) so burned-in caption boxes match the live preview. | `frontend/src/engine/videoBurnIn.ts` |
| **Deterministic Progress Queue** | Serialized `updateJob` writes in `runOnDevicePipeline()` with a promise chain + `jobFinished` guard so progress banners clear immediately on completion. | `frontend/src/engine/browserBackend.ts` |
| **Network-First HTML Service Worker** | Upgraded `sw.js` to `bayan-studio-shell-v5` using Network-First for HTML navigations (with route-aware `/studio/` vs `/` offline fallback) and Cache-First for immutable hashed `/assets/*`. | `frontend/public/sw.js`, `frontend/src/pwa.ts` |
| **Scholarly Glossary Expansion** | Added verified rules for `طلب العلم` (`sought knowledge`), `ابن القيم`, `الإمام أحمد`, `الإمام الشافعي`, `صلى الله عليه وسلم`, `رحمه الله`, `رضي الله عنه`, `إن شاء الله`, and `السنة النبوية`. | `frontend/src/engine/glossary.ts` |

---

## 3. Compute Engine & Device Matrix

| Device Class | Recommended Default Tier | First-Run Model Download | Compute Backend | Expected Experience |
|---|---|---|---|---|
| **Low-RAM Mobile (`<= 4 GB` RAM)** | Lightweight (`Whisper Tiny` + `Opus-MT`) | `~154 MB` (once) | WASM SIMD CPU (auto-fallback) | Fast Arabic→English captions; NLLB-200 600M (`~2.9 GB` RAM) warned on low-RAM devices. |
| **Modern Laptop / Phone (8–16 GB RAM, e.g. i5-8265U + UHD 620)** | **Balanced** (`Whisper Small` + `Opus-MT`) | `~352 MB` (once) | **WebGPU** (verified active on Chromium + Intel UHD 620) or WASM fallback | Smooth UI, real-time WebCodecs H.264 MP4 export (`~3–5 s` for 15.7s clip), `0` UI freezes. |
| **Desktop / High-RAM Laptop (Opt-In)** | High Accuracy (`Whisper Large v3 Turbo` + `NLLB-200 600M`) | `~1.4 GB` (opt-in) | WebGPU (`q4f16`/`q4`) or Native Local Engine (`CTranslate2` + `Intel QSV`) | Best Arabic dialect, Urdu, Persian, and Bengali recognition; worker evicts ASR before loading NLLB-200 to stay within browser RAM budgets. |

---

## 4. Honest Hardware & Browser Limitations

- **First-run ONNX model downloads depend on user bandwidth:** On a cold browser cache, downloading Whisper Small (`~240 MB`) + Opus-MT (`~112 MB`) took ~100–120 seconds total including compilation on first use; subsequent runs reuse the persistent Cache API with `0 MB` downloaded.
- **No zero-error AI claim:** Whisper Small occasionally mishears rare historical proper nouns (e.g., `ابن تينية` instead of `ابن تيمية` in Arabic script, which the glossary still maps cleanly to `Imam Ibn Taymiyyah` in English, or `61` vs `661`). Bayan Studio mitigates this by flagging high-CPS cues and providing fast inline editing + Undo/Redo before burning subtitles into MP4.
- **Older browsers without WebCodecs:** Automatically fall back to real-time `MediaRecorder` capture (`videoBurnIn.ts`), which is slower than WebCodecs H.264.
