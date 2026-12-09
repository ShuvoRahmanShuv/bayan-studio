# Reverse Engineering Report — Captions AI: Videos Subtitles (`com.pixsterstudio.captions`)

## 1. Executive Summary
Static reverse engineering of the user-supplied Play Store split APK bundle for **Captions AI: Videos Subtitles** (`com.pixsterstudio.captions`, version `3.9.3`, `versionCode 85`) was performed using **REA (`rea-agents@7.0.0`)** backed by **JADX Headless MCP `0.8.0`**.

Key conclusion: **The application performs zero on-device speech-to-text, language detection, or neural machine translation.** All AI inference executes in cloud services orchestrated by Firebase Auth, Firebase Cloud Functions, AssemblyAI's REST API, RunPod Serverless GPU, and a Real-ESRGAN video enhancement API. On-device native code is limited to **MobileFFmpeg** (audio extraction, normalization, video compression, and ASS subtitle rendering), OpenMP (`libomp.so`), AndroidX DataStore, and Google Play PairIP integrity protection (`libpairipcore.so`).

---

## 2. Investigated Artifacts & Integrity Digests

| Artifact | Size (Bytes) | SHA-256 | Role / Contents (Observed) | REA Evidence ID |
|---|---:|---|---|---|
| `C:\Users\HP\Downloads\CaptionsAI_APK` | Directory | — | Extracted Play Store split bundle root | `ev_290bf82a3d18082ba4407399a507bac6130c15c19b4d84310efb80947758dfee` |
| `base.apk` | 39,515,638 | `c02ba3bb9bf7a913ae4e7b17f627b25dfdbbffcaf098eacb86e8a06105442330` | 3 DEX files (`classes.dex` 9.18 MB, `classes2.dex` 8.72 MB, `classes3.dex` 7.75 MB), `19,401` top-level classes, `1,731` resources, manifest, fonts, PairIP assets | `ev_3624f660c0e4611c10c3431504c540fbc105d377b398531d5224b6228abfb79c` / `ev_4ca21725e5764db0b0545f2e724fc1455dc101a941e70930ac916dfc8ff68058` |
| `split_config.arm64_v8a.apk` | 30,876,914 | `fa049cfebdd01782cdbdf0ef8846c2efb2477780d0f2ddf6c7729566d7107822` | 12 ARM64 `.so` libraries (MobileFFmpeg stack, `libomp.so`, `libpairipcore.so`, `libdatastore_shared_counter.so`) | `ev_ce44823fd95eea55c3435be8458a02396204a4fbb14fa40626debd2f3f1f1fee` |
| `split_config.xxhdpi.apk` | 153,924 | `85da22ae99385a935089bdfce67283362340e1381f5716f29dfc46c91a42c1ac` | Density-specific drawables and resources (`.png`, `.xml`, `.arsc`, signing metadata) only | `ev_4e9e05bd6dc7689577447b0ff65cd0a4b52c91b48b41713962ae408c4345b97c` |

---

## 3. Epistemic Classification of Findings

### 3.1 Directly Observed Static Evidence (High Confidence)
- **Package & SDK Metadata (`ev_4ca21725e5764db0b0545f2e724fc1455dc101a941e70930ac916dfc8ff68058`):**
  - Package: `com.pixsterstudio.captions`, `versionName = 3.9.3`, `versionCode = 85`, `minSdk = 26`, `targetSdk = 36`.
  - 59 declared Android components (16 activities, 5 activity-aliases, 17 services, 17 receivers, 4 content providers).
  - Key permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW` (floating teleprompter overlays `TPromptFloatingWindow` and `SettingsFloatingWindow`), `FOREGROUND_SERVICE`, `POST_NOTIFICATIONS`, `com.android.vending.BILLING`, `com.android.vending.CHECK_LICENSE`.
- **Application Framework & Dependency Stack:**
  - Native Android Kotlin application using Dagger/Hilt (`com.pixsterstudio.captions.di.*`), Retrofit2 + OkHttp3, Gson, Kotlin Coroutines, AndroidX Room, WorkManager, ExoPlayer2, Glide, Lottie, Qonversion (paywall/subscription A/B tests), Firebase Auth, Firebase Cloud Functions, Firebase Remote Config / Firestore, Firebase Messaging, and Firebase Analytics.
- **Complete Native Library Audit (`ev_ce44823fd95eea55c3435be8458a02396204a4fbb14fa40626debd2f3f1f1fee`):**
  - `libavcodec.so` (20.56 MB), `libavfilter.so` (4.23 MB), `libavformat.so` (2.82 MB), `libomp.so` (1.23 MB), `libpairipcore.so` (608 KB), `libmobileffmpeg.so` (404 KB), `libavutil.so` (357 KB), `libswscale.so` (309 KB), `libswresample.so` (71 KB), `libavdevice.so` (59 KB), `libmobileffmpeg_abidetect.so` (27 KB), `libdatastore_shared_counter.so` (7 KB).
  - Zero ONNX Runtime, TensorFlow Lite, Whisper.cpp, PyTorch Mobile, Vosk, Kaldi, Sherpa-ONNX, or ML Kit speech binaries exist anywhere in the bundle.
- **Asset & Resource Inspection:**
  - Passive ZIP header inspection of the 30 entries under `assets/` showed 16-character opaque files (122–387 KB each) starting with magic bytes `00 49 41 50` (`\x00IAP`), corresponding to Google Play PairIP integrity payloads for `libpairipcore.so`. No ML weight files (`.tflite`, `.onnx`, `.gguf`, `.bin`, `.pt`) exist in any split APK.
  - Bundled subtitle fonts (`notosans_extrabold`, `rubik`, `dm_sans`, `inter`, `montserrat`, `playfairdisplay`, `anton`, `vollkorn`, `georgiaz`), `res/raw/emoji_soft_catalog.txt` (639 KB), and `res/raw/fallback_presets.json` (2.3 KB).
- **UI & Feature Architecture:**
  - `GenerateCaptionsFragment`: Video selection/trimming, FFmpeg audio extraction, dual-provider STT orchestration, automatic failover, and optional post-STT AI translation.
  - `AutoCaptionsFragment` & `EditCaptionsFragment`: Interactive ExoPlayer preview, inline caption editing, ASS karaoke/highlight/emoji styling, RTL handling (`AssRtlUtilsKt`), video export via `CaptionExportCoordinator`, and transcript download (`DownloadTranscriptBottomSheetFragment`, `TranscriptExportEntryKt`).
  - `CaptionTranslationBottomSheetFragment` & `TranslationLanguageSelectBottomSheetFragment`: Target language picker populated directly from `DataUtils.f7108f` (43 language-to-ISO-code mappings).
  - `SelectLanguageFragment`: App UI locale selector (7 UI locales: `en`, `es`, `fr`, `de`, `pt`, `vi`, `hi`).
  - Secondary AI tools: Audio Denoise (`DenoiseViewModel`, `RunPodDenoiseRepository`), Video Background Removal (`RemoveBgViewModel`, `RunPodRemoveBgRepository`), Video Enhancer (`VideoEnhanceViewModel`, `RealEsrganVideoEnhanceRepository`), AI Social Post Prep (`AIViewModel.generatePostSuggestions`), and floating Teleprompter (`TPromptFloatingWindow`).

### 3.2 Runtime Behavior Established Through Controlled Testing
- **Emulator runtime capture: Not observed in this session.** Verification of ADB (`C:\Users\HP\AppData\Local\Android\Sdk\platform-tools\adb.exe devices -l`) returned zero attached devices/emulators at inspection time. No live traffic was captured and no Pixster Studio private backend endpoints were contacted.

### 3.3 Strong Technical Inferences
- Because `HomeLiveDataSource.callSpeechToTextApi` sends `model: "nova"` and parses the response directly into a Deepgram-structured `SpeechToTextResponse` (`results.channels[0].alternatives[0].{words, paragraphs, transcript}`), the Firebase Cloud Function `generateCaptionsSecure` almost certainly proxies to **Deepgram's Nova speech-to-text API** on the backend.
- Because `AIViewModel.translateJsonStructure` sends a ChatGPT-style prompt payload (`model: "gpt-4o-mini"`, `max_tokens: 15000`) to Firebase Cloud Function `processContent` and the data layer defines `ChatGptTurboResponse`, `Choice`, `Message`, and `Usage`, `processContent` almost certainly proxies to **OpenAI's Chat Completions API** on the backend.

### 3.4 Unknown / Inaccessible Internals
- Exact server-side Firebase Cloud Function source code (`generateCaptionsSecure`, `processContent`, `getAssemblyAiKey`), upstream Deepgram Nova tier/version (e.g., `nova-2` vs `nova-3`), exact OpenAI system prompts or temperature overrides applied server-side, rate-limit rules, and server-side credential vaults are inaccessible from client APKs and are not claimed as recovered.
