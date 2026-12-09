# Bayan Studio v5.2 — Android Native Media Pipeline Report

**Date:** 2026-12-09  
**Android Package:** `com.bayanstudio.app`  
**Version:** `5.2.0` (`versionCode 520`)  
**Min SDK / Target SDK:** `24` (Android 7.0) / `35` (Android 15)  
**Native Media Engine:** Android `MediaExtractor` + `MediaMuxer` + `MediaCodec` + **AndroidX Media3 `1.5.1` Transformer** (`media3-common`, `media3-transformer`, `media3-effect`, `media3-muxer`)

---

## 1. Why Native Android Media Replaced WebView Processing

In Bayan Studio v5.1, the Android APK was a pure Capacitor WebView wrapper. Every media operation—reading a video via `file.arrayBuffer()`, decoding audio via `AudioContext.decodeAudioData()`, running Whisper/NLLB ONNX WebAssembly, and encoding burned-in MP4 frames via `video.currentTime` seeking + `ArrayBufferTarget`—ran inside WebView's constrained `sandboxed_process0`. On 4 GB phones (such as Samsung Galaxy A24), this caused `300–650 MB` RAM spikes before AI even began and `1,124–2,899 MB` OOM crashes during inference and export.

Bayan Studio v5.2 replaces every heavy WebView media operation with a dedicated native Java Capacitor plugin (`BayanMediaPlugin.java`) and OpenGL ES HarfBuzz subtitle renderer (`BayanSubtitleOverlay.java`), reducing WebView to a lightweight UI + timeline editor shell.

---

## 2. Native Android Architecture & Implemented Files

| File | Responsibility |
|---|---|
| `mobile/android/app/src/main/java/com/bayanstudio/app/MainActivity.java` | Registers `BayanMediaPlugin`, installs a Capacitor `RouteProcessor` that serves `public/studio/index.html` directly on first paint, and applies Android 15 (API 35) `WindowInsetsCompat` system-bar/cutout padding so status and gesture bars never overlap the Studio header. |
| `mobile/android/app/src/main/java/com/bayanstudio/app/BayanMediaPlugin.java` | Native Capacitor plugin (`@CapacitorPlugin(name = "BayanMedia")`) exposing 8 native methods over a 2-thread background `ExecutorService`. |
| `mobile/android/app/src/main/java/com/bayanstudio/app/BayanSubtitleOverlay.java` | Custom `androidx.media3.effect.BitmapOverlay` rendering styled, bilingual, karaoke-highlighted, and HarfBuzz/ICU-BiDi shaped Arabic/Urdu/Persian/Bengali subtitles into a single cached `ARGB_8888` Bitmap (zero per-frame GC churn). |
| `mobile/android/app/build.gradle` | Configures Java 17, `versionCode 520` / `versionName "5.2.0"`, and AndroidX Media3 `1.5.1` dependencies. |
| `mobile/android/app/src/main/res/xml/file_paths.xml` | Configures `FileProvider` paths (`cache-path`, `files-path`, `external-files-path`) for zero-copy Android Share sheet exports. |
| `frontend/src/engine/nativeAndroidBridge.ts` | TypeScript bridge detecting `window.Capacitor.Plugins.BayanMedia` and routing import, chunk extraction, HTTPS upload, Media3 export, cancellation, sharing, and cleanup through native code. |

---

## 3. Native Plugin Methods & Memory Behavior

| Plugin Method | Native Android Implementation | JS Heap Allocation |
|---|---|---:|
| `getDeviceMemoryInfo()` | Queries `ActivityManager.getMemoryInfo()` (`totalMem`, `availMem`, `lowMemory`, `isLowRamDevice()`) and probes `MediaCodecList` for hardware `video/avc` encoders. Flags `isLowRamTier = true` when `totalRamMb <= 4600` and recommends `720p` export. | `0 MB` |
| `pickMediaFile()` | Launches Android's system document picker (`ACTION_OPEN_DOCUMENT` for `video/*` and `audio/*`), streams the selected URI via `ContentResolver.openInputStream()` in **64 KB** chunks into `cacheDir/bayan_sources/` (auto-pruning older sources beyond 3), probes width/height/rotation/duration via `MediaMetadataRetriever`, and returns a streaming Capacitor `/_capacitor_file_/` preview URL. | `0 MB` |
| `extractAudioChunks(uri, chunkDurationSec)` | **Fast path:** Uses `MediaExtractor` + `MediaMuxer` to copy AAC audio packets directly into `<= 60 s` `.m4a` chunks on disk with zero re-encoding (~0.2 s, ~450 KB/min). **Fallback path:** Uses `MediaCodec` decode + 16 kHz mono PCM resampling into `.wav` chunks for non-AAC tracks (Opus, Vorbis, AC3, MP3). | `0 MB` |
| `uploadAudioChunk(...)` | Streams each disk chunk directly over HTTPS (`HttpURLConnection.setChunkedStreamingMode(16384)`) as `multipart/form-data` to `bayan-studio-api.bayan-studio.workers.dev/v1/transcribe-chunk` with idempotent `X-Bayan-Job-Id` and `X-Bayan-Chunk-Index` headers, deleting each temporary chunk file immediately after upload. | `0 MB` |
| `exportSubtitledVideo(...)` | Configures **AndroidX Media3 `1.5.1` `Transformer`** (`video/avc` hardware encoder, original audio track preserved, `Presentation.createForWidthAndHeight` 720p low-RAM scaling when requested, `OverlayEffect(BayanSubtitleOverlay)` for burned-in subtitles). Streams directly from input file to `ExternalFilesDir/Movies/BayanStudio/*.mp4`, pushes progress events (`exportProgress`) every 250 ms, and indexes output via `MediaScannerConnection`. | `0 MB` |
| `cancelNativeExport(exportId)` | Cancels active `Transformer` instance on the main thread and deletes any partial MP4 file. | `0 MB` |
| `shareNativeFile(filePath)` | Generates a scoped `FileProvider` `content://` URI (`com.bayanstudio.app.fileprovider`) with `FLAG_GRANT_READ_URI_PERMISSION` and opens the native Android Share sheet (`ACTION_SEND`, `video/mp4`). | `0 MB` |
| `cleanupTempFiles()` | Sweeps temporary audio chunk files from `cacheDir/bayan_chunks` (while `pickMediaFile()` auto-prunes source cache files beyond the latest 3). | `0 MB` |

---

## 4. Arabic, Urdu, Persian & Bengali Subtitle Shaping (`BayanSubtitleOverlay`)

Unlike browser canvas text fallbacks that can break RTL punctuation or ligatures across OEM WebViews, `BayanSubtitleOverlay` uses Android's native `android.text.StaticLayout` backed by **HarfBuzz + ICU BiDi**:
- Detects RTL scripts (`ar`, `ar-eg`, `ar-sa`, `ar-lb`, `ar-ma`, `ur`, `fa`, `he`) and applies `TextDirectionHeuristics.RTL` vs `TextDirectionHeuristics.LTR` independently per track.
- Supports all three Bayan Studio caption modes: **Translated Only**, **Original Only**, and **Bilingual (Original RTL top + Translated bottom)** with custom pill background opacity, outline stroke, drop shadow, max-width wrapping, vertical placement (`position_y_pct`), optional speaker prefixes, and **karaoke active-word highlighting** (`ForegroundColorSpan` on the active `WordCue` timestamp).
- Caches a single `ARGB_8888` `Bitmap` + `Canvas` per export and skips redraws whenever the active cue + active word key (`lastRenderedKey`) is unchanged, avoiding per-frame allocations on 4 GB RAM phones.

---

## 5. Key Packaging & Startup Optimizations

1. **Marketing Video Stripping:** During Android asset sync, homepage marketing MP4s (`public/media/`) are stripped from the APK, keeping the signed release **`BayanStudio-Android.apk` at ~8.2 MB** (and `BayanStudio-Android.aab` at ~8.0 MB) instead of shipping 30+ MB of desktop hero videos.
2. **Direct Studio Boot via Capacitor `RouteProcessor`:** During emulator visual verification of the initial v5.2 build, inspecting the actual screenshot caught an infinite redirect loop caused by Capacitor's `WebViewLocalServer` (`html5mode = true`) routing `/studio/` (no `.html` extension) back to root `index.html`. Installing a native `RouteProcessor` in `MainActivity.java` plus updating fallback redirects to `/studio/index.html` and disabling Service Worker registration inside native WebView resolved the blank screen completely and boots straight into `/studio/index.html` on first paint.
