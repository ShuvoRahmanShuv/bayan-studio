# Bayan Studio v8.2 — Free Multilingual & Bangla (বাংলা) AI Video Captioning, Translation & Local MP4 Studio

[![Live Web Studio](https://img.shields.io/badge/Live%20Web%20Studio-bayan--studio.pages.dev-EC6A45?style=flat-square)](https://bayan-studio.pages.dev/)
[![Latest Release](https://img.shields.io/badge/Release-v8.2.0-161513?style=flat-square)](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.2.0)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](THIRD_PARTY_NOTICES.md)

**Bayan Studio** is a free, transparent, cross-platform AI video captioning, multilingual subtitle translation (including **Any Language → Bangla (`বাংলা`, `bn-BD`)** and **English**), and local burned-in MP4 export studio built for **Web**, **Installable PWA**, **Windows x64 (`BayanStudio-Setup.exe`)**, and **Signed Android (`BayanStudio-Android.apk` & `.aab`)**.

> **Transparent Hybrid Privacy & $0 Core Architecture:** Your original video files, caption editing, and final burned-in H.264 MP4 rendering stay **100% local on your device** (0 bytes of video uploaded). On phones and browsers (default Mobile-First Cloud AI mode), only compact extracted mono audio chunks (`≤60 s`) route over HTTPS to verified Zero-Data-Retention free AI providers with explicit user consent — zero local gigabyte model downloads required on 3–4 GB RAM Android phones. Optional **Desktop Local AI Mode** runs offline Whisper + NLLB-200 on ≥8 GB PCs. Zero paid fallbacks.

---

## Interface Preview

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://bayan-studio.pages.dev/"><img src="./docs/assets/bayan-home-v8.jpg" alt="Bayan Studio v8.2 Landing and Real-Time Arabic/English Subtitle Stage" width="100%" /></a>
      <br /><sub><strong>Landing &amp; Signal Stage</strong> — Bilingual subtitle preview and waveform assembly</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://bayan-studio.pages.dev/studio/"><img src="./docs/assets/bayan-studio-ui-v8.jpg" alt="Bayan Studio Workstation with Multi-Provider ZDR AI Routing" width="100%" /></a>
      <br /><sub><strong>Studio Workstation</strong> — Multi-provider ZDR AI engine selector and consent gate</sub>
    </td>
  </tr>
</table>

---

## What's New in v8.2.0

- **Full-Page Motion & Transition Experience (`v8.2.0`):** Art-directed opening choreography (instant-safe 3-line baseline-masked editorial headline, 35mm cinema aperture hero reveal, scroll-elevated header with `2px` Vermilion progress playhead, magnetic fine-pointer CTAs), distinct section-by-section choreography across every homepage chapter, `2px` Vermilion Before/After caption monitor curtain wipe, **Interactive Multilingual RTL/LTR Script Assembly Stage** (`العربية`, `বাংলা`, `اردو`, `فارسی`, `English → বাংলা`), **Interactive Animated SVG Hybrid Privacy Data-Boundary Schematic** (`Cloud AI (ZDR)` ↔ `Desktop Offline`), spring-eased sliding Monthly/Annual billing pill with price roll, smooth WAAPI FAQ accordions, and a Closing Aperture CTA band with a pen-drawn `pathLength="1"` SVG flourish — zero new npm dependencies and full `prefers-reduced-motion` support (`0 px` overflow across `360px`–`1440px`).
- **Preserved Pen-Drawn SVG Workflow Connector & Step 2 Interaction (v8.1.1):** Continuous viewport-triggered `pathLength="1"` SVG pen-stroke connector (horizontal beneath all 5 stages on desktop, vertical spine on mobile, moving pen-tip highlight), working Step 2 (`Speech recognition`) click/tap/keyboard interaction, and stage-switch micro-crossfade.
- **Any-Language → Bangla (`বাংলা`, `bn-BD`) Translation:** Independent Source Language (including Auto-Detect) and Target Language (`Bangla (বাংলা)`, `English`, `Arabic`, `Urdu`, `Persian`, `Hindi`, `Turkish`, `Indonesian`, `French`, `Spanish`) powered by strict Bengali Unicode validation, Bangladeshi standard Bangla phrasing, target-scoped scholarly glossary filtering, and verified multi-provider routing (`Groq Qwen 3.8 27B / GPT-OSS-120B` → `Cloudflare Workers AI ZDR Llama 3.3 70B / Mistral Small 3.1`, plus opt-in `Gemini 3.5 Flash-Lite` and `OpenRouter :free`).
- **Dedicated Independent Caption Background Controls:** Standalone **Caption Background** section in the Studio inspector (`On/Off` toggle, Background Color, canonical `0–100%` Opacity, Horizontal & Vertical Padding, Corner Radius, 5 quick presets, `All Captions` vs `Selected Caption` per-cue overrides, `Apply to All Captions`, and full Undo/Redo). Tightly wraps each caption's actual text bounding box across live preview, WebCodecs/Canvas MP4 burn-in, AndroidX Media3 OpenGL export, FFmpeg/libass desktop export, and ASS/VTT sidecars — strictly independent of font, outline, shadow, alignment, and animation.
- **Cinema Subtitle Lab Interface (v8.0+):** Warm Carbon & Warm Archival Linen editorial workstation (`32/32` WCAG AA contrast pairs), flush 56px navigation, mobile 1:1 swipe-to-dismiss drawer, inline `0.01 s` timing & single-segment AI re-translation, optional PBKDF2-SHA256 accounts (Guest Mode remains 100% usable without sign-in), and opt-in D1 subtitle-only project sync.

---

## Four Distributions — Unified v8.2.0 (`versionCode 820`)

| Platform | Download / Access | AI & Video Engine | Operating Cost |
| --- | --- | --- | --- |
| **Public Website** | [https://bayan-studio.pages.dev](https://bayan-studio.pages.dev/) ([Open Studio](https://bayan-studio.pages.dev/studio/)) | Multi-Provider Free Cloud AI Router (Groq + Cloudflare Workers AI ZDR + opt-in Gemini / OpenRouter) + Local WebCodecs H.264/AAC MP4 Burn-In | **$0 / month** (Cloudflare Pages + Workers + D1 Free) |
| **Installable PWA** | Chrome / Edge **Install App** (`manifest.webmanifest` + `sw.js` `v8.2.0`) | Offline cached shell + IndexedDB local project workspace + optional Desktop Local ONNX (`@huggingface/transformers`) | **$0** |
| **Windows Desktop** | [BayanStudio-Setup.exe (v8.2.0)](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.2.0/BayanStudio-Setup.exe) (`x64` NSIS) | Standalone Electron 35 desktop app + automatic detection of optional local Python/FFmpeg Intel QSV turbo backend (`START_BAYAN_STUDIO.bat`) | **$0** (GitHub Releases) |
| **Android App** | [BayanStudio-Android.apk (v8.2.0)](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.2.0/BayanStudio-Android.apk) · [.aab](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.2.0/BayanStudio-Android.aab) | Capacitor 7 native Android app (`com.bayanstudio.app`, minSdk 23, `versionCode 820`) with Zero-RAM Cloud AI streaming + hardware AndroidX Media3 `Transformer` MP4 export + HarfBuzz RTL/Bengali shaping | **$0** (GitHub Releases) |

Verify binary integrity against [SHA256SUMS.txt](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.2.0/SHA256SUMS.txt) on every release. All prior releases (`v4.0.0` through `v8.1.1`) remain archived on [GitHub Releases](https://github.com/ShuvoRahmanShuv/bayan-studio/releases).

---

## Core Video Workflow

1. **Import Video or Audio (`MP4`, `MOV`, `MKV`, `WebM`, `WAV`, `MP3`, `M4A`)** — original video files never leave your device.
2. **Choose Source & Target Languages Independently:** Auto-detect or manually pick Arabic (MSA, Egyptian, Gulf, Levantine, Moroccan), Urdu, Persian, Bangla, Hindi, English, Turkish, Indonesian, French, or Spanish, and translate into **Bangla (বাংলা)**, **English**, or any supported target language.
3. **Select Your AI Engine:** Use **Auto (Recommended)** (Zero-Data-Retention Groq + Cloudflare failover) or manually split Speech Recognition and Translation providers, with explicit opt-in consent gates for Google Gemini Free and OpenRouter `:free` models plus optional session-only BYOK keys.
4. **Edit Captions, Timing & Background:** Refine text with `0.01 s` timing precision, word-timing preservation, single-segment AI re-translation, target-scoped scholarly glossary rules, 6 platform presets, and dedicated independent **Caption Background** styling (global or per-caption override).
5. **Export Finished Subtitled MP4 & Sidecars:** Render burned-in H.264/AAC MP4 directly on-device (WebCodecs on web/desktop, AndroidX Media3 hardware encoder on Android, or FFmpeg `h264_qsv`/`libx264` + `libass` in optional local turbo mode), or download `.ass`, `.vtt`, `.srt`, and `.txt` subtitle files.

---

## Documentation & Engineering Guides

- [PROJECT_STATE.md](PROJECT_STATE.md) — Current live production versions, architecture, D1 migrations, and verified QA status.
- [DESIGN.md](DESIGN.md) — Canonical "Cinema Subtitle Lab" design system tokens, WCAG AA contrast matrix, and motion guardrails.
- [docs/V8_2_MOTION_STORYBOARD.md](docs/V8_2_MOTION_STORYBOARD.md) & [docs/V8_2_MOTION_QA_REPORT.md](docs/V8_2_MOTION_QA_REPORT.md) — V8.2 full-page motion token system, section-by-section storyboard, and 6-profile Playwright + MP4 QA verification.
- [docs/V8_0_UNSLOP_DESIGN_DIRECTION.md](docs/V8_0_UNSLOP_DESIGN_DIRECTION.md) & [docs/V8_0_VISUAL_QA_REPORT.md](docs/V8_0_VISUAL_QA_REPORT.md) — V8 visual redesign direction and desktop/mobile QA evidence.
- [docs/V63_ACCURACY_AND_RELIABILITY_QA.md](docs/V63_ACCURACY_AND_RELIABILITY_QA.md) — Reproducible Arabic dialect, Urdu, Persian, and Bengali WER/CER + timing benchmarks.
- [docs/V7_MONETIZATION_AND_COST_MODEL.md](docs/V7_MONETIZATION_AND_COST_MODEL.md) & [docs/V7_SEO_AEO_GEO_VALIDATION.md](docs/V7_SEO_AEO_GEO_VALIDATION.md) — Free-tier quota math, Paddle webhook readiness, and 16-page static SEO validation.
- [docs/PRIVACY_AND_DATA_FLOW.md](docs/PRIVACY_AND_DATA_FLOW.md) · [docs/FREE_DEPLOYMENT_RESEARCH.md](docs/FREE_DEPLOYMENT_RESEARCH.md) · [docs/ANDROID_INSTALLATION_GUIDE.md](docs/ANDROID_INSTALLATION_GUIDE.md) · [docs/WINDOWS_APP_GUIDE.md](docs/WINDOWS_APP_GUIDE.md) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## Local Development & Cross-Platform Release Build

```powershell
# 1. Build static Web, PWA & 15 SEO pages (frontend/dist)
cd frontend; npm run build

# 2. Typecheck & preview Cloudflare Worker API
cd worker; npm run typecheck; npx wrangler dev

# 3. Build synchronized Web + Signed Android (APK/AAB) + Windows NSIS (.exe) candidates
.\scripts\build-release-candidates.ps1 -Version "8.2.0" -VersionCode 820 -PreviewBranch "v8-2-preview"

# 4. Optional local Windows Python/FFmpeg Intel QSV turbo backend
.\START_BAYAN_STUDIO.bat
```
