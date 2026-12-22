# Bayan Studio V9.0.0 — Fast Hardware Video Export Architecture & Benchmarks

**Hardware Verified On:** HP EliteBook 840 G6 · Intel Core i5-8265U · Intel UHD Graphics 620 (Driver `31.0.101.2141`) · 16 GB RAM · Windows 11 · FFmpeg `9.1-full_build` · Chrome Headless WebCodecs.

---

## 1. Root Cause of Slow V8.4 Video Exports

Profiling the V8.4 export pipeline uncovered three stacked bottlenecks:
1. **Browser `video.currentTime = t` Seek Thrashing (`videoBurnIn.ts`):** Seeking 24 times/sec forced the browser decoder to repeatedly rewind to keyframes (`50–100×` redundant H.264 decoding). On a 30s 720p clip, the seek loop alone took **`33.46s` (`0.90×` realtime)** before even drawing captions or re-encoding audio.
2. **Redundant Audio Re-Encoding & Static Caption Redrawing:** V8.4 decoded full AAC audio into Float32 PCM in JS RAM and re-encoded it via `AudioEncoder`, while also re-measuring and repainting unchanged subtitle text 24 times per second.
3. **Full-Frame Single-Threaded `libass` Blending in FFmpeg:** Even when FFmpeg used `h264_qsv`, full-frame `ass` software subtitle rasterization consumed `72%` of total 1080p render time (`11.81s` out of `14.55s`), and the Electron desktop app lacked direct native FFmpeg hardware IPC.

---

## 2. V9.0.0 4-Tier Fast Export Architecture

| Tier | Trigger Condition | Pipeline | Real Measured Speed |
|---|---|---|---|
| **Tier 0: Zero-Reencode Passthrough** | `!burnIn && resolution === "original"` | Direct container stream copy (`-c copy` / Blob slice / Android stream copy) | **`824×` realtime** (10 min in `0.73s` desktop; `0.01s` browser) |
| **Tier 1: Native Desktop Hardware FFmpeg IPC** | Electron Windows (`desktop/nativeExporter.cjs`) & Local Backend (`backend/app/video_exporter.py`) | Real hardware probe (`h264_qsv`, `hevc_qsv`, `h264_mf`, fallback `libx264`; excludes broken `h264_d3d12va`) + **sparse pre-rendered caption-band PNG concat (`yuva420p`)** + `-c:a copy` AAC passthrough | **`6.66×–7.77×` realtime at 720p** (`10 min` in `77.18s`), **`3.28×–3.63×` realtime at 1080p**, **`39–42 MB` RAM** |
| **Tier 2: Streaming Browser WebCodecs** | Public Web & PWA (`mp4Demuxer.ts` + `videoBurnIn.ts`) | Zero-dependency ISO-BMFF MP4 demuxer -> sequential hardware `VideoDecoder` (zero seeking!) -> cached offscreen caption bitmap layer -> hardware `VideoEncoder` (`avc1`/`hvc1`) -> **raw AAC packet copy** | **`2.75×` realtime** (`30s 720p` bilingual gradient in `10.92s` vs `33.46s+` V8.4 seek baseline) |
| **Tier 3: Native AndroidX Media3 Hardware** | Android APK/AAB (`BayanMediaPlugin.java` + `BayanSubtitleOverlay.java`) | Hardware `MediaCodec` + cached HarfBuzz/ICU `BitmapOverlay` with V9 gradient/word-pill/animation/safe-area parity + zero-reencode passthrough + live speed (`x`) & ETA | Hardware-accelerated streaming (0 MB WebView video heap) |

---

## 3. Real Measured Benchmarks (All Outputs `ffprobe`-Verified)

### A. Native Windows Desktop (`Intel UHD 620`, `FFmpeg 9.1-full_build`)

Real probed encoder availability on this machine:
- `h264_qsv`: **PASS** (`exit 0`)
- `hevc_qsv`: **PASS** (`exit 0`)
- `h264_mf`: **PASS** (`exit 0`)
- `libx264`: **PASS** (`exit 0`)
- `h264_d3d12va`: **EXCLUDED** (failed real probe with `exit -22` — driver RC mode unsupported)

| Benchmark Case | Encoder Used | Wall Time | Speed Ratio | Output Size | `ffprobe` Streams | Peak RSS RAM |
|---|---|---:|---:|---:|---|---:|
| *V8.4 Baseline: 30s 1080p FFmpeg ASS* | `libx264` + `ass` | *14.84s* | *2.02×* | *1.87 MB* | `h264 / yuv420p / aac` | — |
| **V9: 30s 720p Fast (Plain)** | `h264_qsv` | **4.50s** | **6.66×** | `0.77 MB` | `h264 / yuv420p / aac` | `40 MB` |
| **V9: 30s 720p Balanced (Animated)** | `h264_qsv` | **5.60s** | **5.36×** | `0.82 MB` | `h264 / yuv420p / aac` | `39 MB` |
| **V9: 30s 720p Best Quality (Animated)** | `h264_qsv` | **6.92s** | **4.34×** | `0.84 MB` | `h264 / yuv420p / aac` | `40 MB` |
| **V9: 30s 720p Fast HEVC** | `hevc_qsv` | **6.21s** | **4.83×** | `0.88 MB` | `hevc / yuv420p / aac` | `40 MB` |
| **V9: 30s 720p Fast CPU Fallback** | `libx264` | **4.48s** | **6.70×** | `1.06 MB` | `h264 / yuv420p / aac` | `41 MB` |
| **V9: 30s 1080p Fast (Plain)** | `h264_qsv` | **9.15s** | **3.28×** | `0.91 MB` | `h264 / yuv420p / aac` | `41 MB` |
| **V9: 30s 1080p Balanced (Animated)** | `h264_qsv` | **9.61s** | **3.12×** | `0.97 MB` | `h264 / yuv420p / aac` | `41 MB` |
| **V9: 3 min 720p Fast** | `h264_qsv` | **26.61s** | **6.77×** | `4.51 MB` | `h264 / yuv420p / aac` | `41 MB` |
| **V9: 3 min 1080p Fast** | `h264_qsv` | **49.61s** | **3.63×** | `5.54 MB` | `h264 / yuv420p / aac` | `42 MB` |
| **V9: 10 min 720p Fast** | `h264_qsv` | **77.18s** | **7.77×** | `15.01 MB` | `h264 / yuv420p / aac` | `42 MB` |
| **V9: 10 min 720p Zero-Reencode Copy** | `stream_copy` | **0.73s** | **824.18×** | `12.53 MB` | `h264 / yuv420p / aac` | `42 MB` |

### B. Real Browser WebCodecs Benchmark (Chrome Headless on `i5-8265U / UHD 620`)

| Benchmark Case (`src_30s_720p.mp4`, `1280×720`, `30.02s`) | Pipeline | Wall Time | Speed Ratio | Output Size | `ffprobe` Verification |
|---|---|---:|---:|---:|---|
| *V8.4 Seek Loop Alone (96 seeks / 4s = 4.46s)* | `video.currentTime` seek (decode only) | *33.46s* (extrap.) | *0.90×* | — | — |
| **V9.0.0 Full Bilingual Gradient Burn-In** | `webcodecs_stream_avc1.640028+aac_copy` | **10.92s** | **2.75×** | `2.91 MB` | `h264 (1280×720 yuv420p) + aac (30.023s)` |
| **V9.0.0 Browser Zero-Reencode Passthrough** | `stream_copy_zero_reencode` | **0.01s** | **>3000×** | `0.71 MB` | Original container preserved |
