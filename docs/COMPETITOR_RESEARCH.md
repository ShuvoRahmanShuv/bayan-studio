# Competitor & Reference Application Research Report

**Scope:** Product, UX, AI pipeline, caption styling, and video rendering study across **Captions AI (`com.pixsterstudio.captions`)**, **CapCut**, **VEED.io**, and **Descript**, used to design **Bayan Studio v3** as an independent, local-first AI video captioning and subtitle translation studio.

---

## 1. Reference Application: Captions AI: Videos Subtitles (`com.pixsterstudio.captions` v3.9.3)

### Evidence Basis & Runtime Status
- **Static Evidence (Verified via REA on `base.apk`, `split_config.arm64_v8a.apk`, `split_config.xxhdpi.apk`):** Complete package, DEX decompilation, manifest, native library inventory, and network/export paths documented in `docs/REVERSE_ENGINEERING_REPORT.md`, `docs/AI_ENGINE_REPORT.md`, and `docs/SPEECH_PIPELINE_REPORT.md`.
- **Android Emulator Runtime Status:** `adb.exe devices -l` returned `0` attached devices/emulators during verification, so live emulator interaction was **not observed** and is not fabricated here. All reference workflow facts below come from verified APK classes and official product documentation (`pixsterstudio.com/apps/captions`).

### Observed End-to-End Architecture & Product Workflow
1. **Video Import & Audio Extraction:** User imports a video on Android; `GenerateCaptionsFragment$singleVideoSend$1` invokes bundled MobileFFmpeg (`-vn -acodec libmp3lame -ar 16000 -ac 1 -q:a 3`) to extract `16 kHz` mono MP3 while preserving the original video for final burn-in.
2. **Cloud Speech Recognition with Failover:** Primary STT uploads Base64 MP3 through Firebase callable `generateCaptionsSecure` (`model="nova"`, Deepgram-shaped JSON with word timestamps); automatic failover uses AssemblyAI Universal (`speech_models=["universal"]`, `language_detection=true`, `code_switching=true`) shaped back via `DeepgramShaper`.
3. **Two-Stage Translation:** Separate post-STT pass (`AIViewModel.translateJsonStructure`) sends serialized timestamped caption blocks to Firebase callable `processContent` (`gpt-4o-mini`, `max_tokens=15000`), preserving `[start, end]` boundaries while translating text across 43 languages.
4. **RTL & ASS Burn-In Rendering:** Static DEX inspection found dedicated ASS subtitle utilities (`AssRtlUtilsKt`) explicitly handling RTL languages (`ar`, `fa`, `ur`, `ps`, `sd`, `he`, `yi`) and stripping stray BiDi controls before MobileFFmpeg burns styled `.ass` subtitles back onto the user's video into a finished MP4 — with TXT/SRT export strictly as secondary sidecar options.

---

## 2. Competing Commercial Products Comparison

| Dimension | Captions AI (Pixster Studio) | CapCut | VEED.io | Descript | **Bayan Studio v3 (Clean-Room Target)** |
|---|---|---|---|---|---|
| **Primary Product Goal** | Mobile-first AI video captions + burn-in MP4 | Short-form video editor with trendy animated word-by-word captions + bilingual translate | Browser-based cloud video editor with 125+ language subtitle translator & MP4 export | Long-form podcast/video editor with text-based timeline editing & synced captions | **Local-first desktop/web AI Video Caption & Translation Editor exporting burned-in MP4** |
| **Speech Detection & ASR** | Cloud Deepgram Nova -> AssemblyAI failover | Proprietary cloud ASR | Cloud multilingual ASR | Cloud ASR + forced word alignment | **100% Local `faster-whisper` (`large-v3-turbo`/`medium`/`small` int8 CPU) + word-level timestamps** (+ optional modular cloud providers) |
| **Translation & Context** | Separate `gpt-4o-mini` JSON pass | Built-in auto-translate over caption track | One-click 125+ language subtitle translator | Multi-language transcript translation | **Dedicated Local `NLLB-200` (200 langs, Arabic dialect tags `arb`/`arz`/`ars`/`apc`/`ary`) + Custom Scholarly/Islamic Glossary** |
| **Word-Level Highlighting** | Active-word highlight templates | Karaoke / active-word pop presets | Active-word highlight templates | Fancy Captions active-word highlight | **Live Canvas + ASS Burn-In Active-Word Karaoke Highlighting** (source & projected translated words) |
| **Caption Editing & Timeline** | Mobile block edit + style presets | Full visual timeline: split, merge, timing drag, search | Timeline tracks + side caption list + style templates | Text-based editing + timeline + undo/redo | **Visual interactive timeline (click/seek/split/merge/add/delete), start/end editors, search & replace, undo/redo, CPS readability meter** |
| **Arabic RTL & Bilingual** | Explicit RTL ASS shaping (`AssRtlUtilsKt`) | Supports RTL + bilingual captions | Supports RTL + dual-language subtitles | Limited RTL styling ergonomics | **Native HarfBuzz/FriBidi `libass` (`shaper=complex`) + stacked non-overlapping Bilingual ASS layout** |
| **Final Delivery** | Burned-in MP4 (primary) + SRT/TXT | Burned-in MP4 (720p/1080p/4K) + SRT | Cloud-rendered burned-in MP4 + SRT/VTT | Cloud/local rendered MP4 + SRT/VTT | **Hardware-accelerated Intel Quick Sync (`h264_qsv`) / `libx264` Burned-in MP4 (Original/1080p/720p) + optional soft `mov_text` + ASS/SRT/VTT** |
| **Cost & Privacy** | Subscription / cloud upload | Paid Pro for auto-translate/export | Subscription / cloud upload | Subscription / cloud upload | **$0 / 100% Local & Strict Offline Mode** (private videos never leave the user's PC) |

---

## 3. Core Engineering Lessons Adopted from Market Leaders

1. **Video-First Workspace Hierarchy:** Every successful captioning tool (CapCut, VEED, Captions AI) places the **live video preview with styled captions** and **interactive timeline** at the center of the workspace, with **Export Video (MP4)** as the primary CTA—never burying video output behind plain text exports.
2. **Reading-Speed & Timing Synchronization:** Commercial subtitlers enforce readability limits (`<= 42 chars/line`, `max 2 lines`, `15–20 CPS`, `>= 0.8 s` display time, zero cue overlap) and re-segment long ASR sentences using word-level timestamps before styling.
3. **Two-Track Bilingual Non-Overlap:** Bilingual lectures (e.g., Arabic speech with English translation) require separate vertical margin anchors (Original RTL stacked cleanly above Translated English) rather than cramming mixed BiDi runs into one unstable line.
4. **Preset-First Styling with Deep Controls:** Creators rarely build styles from scratch; they pick a platform preset (YouTube Clean, TikTok Bold Karaoke, Shorts Pill, Documentary Editorial, Lecture Bilingual, Educational High Contrast) and tweak font size, position, outline, or active-word highlight color.
5. **Fast Human Review Loop:** Because no ASR or MT engine is 100% error-free on regional Arabic dialects or scholarly proper nouns, surfacing uncertain segments, CPS warnings, search-and-replace, undo/redo, and glossary enforcement turns raw AI output into publishable video captions in minutes.
