# Bayan Studio — Mobile Performance & Low-RAM Architecture Report (V8.4)

## 1. Target Device Constraints
- **Primary Physical Mobile Target:** Samsung Galaxy A24 (`4 GB RAM`, MediaTek Helio G99, Android).
- **Constrained Web Profiles Audited:** `360×800`, `390×844`, and `430×932` mobile viewports with touch input and low-RAM tiers (`<= 4 GB`).
- **Verification Honesty:** Automated browser mobile emulation and build/signature checks were executed on Windows; physical Galaxy A24 on-device APK acceptance remains pending owner install and is explicitly NOT claimed verified yet.

## 2. Architecture Selection per Platform
| Stage | Android Native APK (`Capacitor + Media3`) | Mobile Web / PWA (`3–4 GB RAM`) | Desktop (`>= 8 GB RAM`) |
| --- | --- | --- | --- |
| **Media Intake** | Native `ContentResolver` URI (0 MB WebView copy) | File Blob (`<= 160 MB` mobile RAM guard) | Full local File / IndexedDB |
| **Audio Extraction** | Native `MediaExtractor` → 60s disk chunks (`0 MB` JS heap) | Single-pass `AudioContext` downmix → 16 kHz mono WAV (`<= 1.92 MB`/chunk), immediate blob release after upload | 16 kHz mono WAV or local FFmpeg |
| **ASR & Translation** | Cloud AI Router (`0 MB` local AI weights) | Cloud AI Router (`0 MB` local AI weights) | Cloud AI default or optional offline Whisper + NLLB |
| **MP4 Subtitle Burn-In** | Hardware AndroidX Media3 `Transformer` + OpenGL `BayanSubtitleOverlay` (720p low-RAM cap) | WebCodecs H.264/AAC (`mp4-muxer`) + MediaRecorder fallback | WebCodecs H.264 or local FFmpeg (`h264_qsv`/`libx264`) |

## 3. V8.4 Mobile Optimizations Implemented
1. **Monotonic Memory Release:** Each chunk's WAV `Blob` is cleared (`ch.blob = new Blob([])`) immediately after chunk upload finishes rather than holding all chunks in RAM across 3–10 minute videos.
2. **Chunk Resume Checkpoints:** Mobile background tab sleep or network switches no longer force restarting multi-minute videos from chunk 0.
3. **Offline-Aware Upload Retry:** Detects `navigator.onLine === false`, waits up to 12 s for reconnect, and retries up to 3 times with jittered backoff.
4. **Lean APK Footprint:** Marketing `/media/` showcase videos are stripped during `build-release-candidates.ps1` sync so the signed Android APK stays ~8.4–8.5 MB (zero bundled gigabyte AI models).
5. **Mobile Navigation & Touch Targets:** Immediate top-bar **Install** and **Studio** controls (`>= 36px` height, `0px` horizontal overflow at `360px`/`390px`/`430px`) + fixed mobile navigation drawer.
