# Bayan Studio — Export & Download Reliability Report (V8.4)

## 1. Root Causes Found in Silent Export / Download Failures
1. **Mobile Quick Export button appeared to do nothing (`main.ts:946`):** Clicking `#quick-export-mp4-btn` switched the inspector tab state without scrolling `#inspector-export` into view or focusing `#render-mp4-btn` on stacked mobile layouts.
2. **Duplicate concurrent exports (`main.ts:3561` & `browserBackend.ts:1402`):** `renderMp4Btn` re-enabled immediately after starting the background async render, letting double-taps launch overlapping WebCodecs encoders and crash low-RAM browsers.
3. **IndexedDB completion overwrite race (`browserBackend.ts:1537`):** Unserialized `void idbSaveExport(record)` progress writes raced against the final `await idbSaveExport(record, res.blob)`, occasionally overwriting `completed` back to `rendering`.
4. **Detached `<video>` load hang (`videoBurnIn.ts:443`):** Missing `video.load()` call and missing timeout could stall mobile Chrome/Safari silently before frame 0.
5. **Broken `retryExport` in browser mode (`api.ts:607`):** Clicking Retry Render threw a hardcoded error instead of restarting export.
6. **Expired user activation & Android WebView `blob:` download blocks (`main.ts:3677` & `browserBackend.ts:1644,1675`):** Awaiting IndexedDB before calling `a.click()` dropped user gesture activation on mobile browsers, and Android Capacitor WebView silently ignored `<a href="blob:" download>` for `.srt`/`.vtt`/`.ass` subtitle files.

## 2. V8.4 Fixes Implemented
- **Honest Export State Machine:** `preparing` → `rendering` → `encoding` → `muxing` → `finalizing` → `completed` / `failed` / `cancelled`.
- **Serialized IDB Writes & Concurrency Lock:** `runningBrowserExportJobIds` blocks overlapping renders per project, and `exportWriteChain` guarantees final blob persistence strictly follows all progress ticks.
- **WebCodecs Load Guard & Cleanup (`videoBurnIn.ts`):** Explicit `video.load()`, 15-second load timeout with actionable error message, non-empty output validation (`>= 256` bytes), and canvas/URL teardown in `finally`.
- **Synchronous Direct Download Links & Native Platform Handlers:**
  - **Web / Mobile Chrome / Safari:** Renders a direct synchronous `<a href="blob:..." download="...mp4">Download MP4</a>` using the pre-materialized Blob URL so browser user-activation is never lost.
  - **Android Capacitor APK:** Video export streams through native AndroidX Media3 + `FileProvider` Share/Save; subtitle files (`.srt`/`.vtt`/`.ass`/`.txt`) now write via `@capacitor/filesystem` and open `@capacitor/share`.
  - **Windows Desktop (Electron 35):** Exposes sandboxed `bayanDesktop.openDownloadsFolder()` IPC so **Open Downloads Folder** opens the user's Downloads directory cleanly.
- **Working Browser Retry:** Implemented `browserRetryExport(exportId)` reusing saved captions without repeating ASR or translation.
- **Zero Silent Failures:** Every export/download catch surfaces a clear toast and logs privacy-safe `export_failed` / `download_failed` counters.
