# Bayan Studio v4 — Public, Zero-Cost, On-Device AI Video Captioning & Translation Studio

Bayan Studio is a **100% free, zero-server, on-device AI video captioning, Arabic & multilingual subtitle translation, and MP4 rendering studio** available across four platforms — **Public Website**, **Installable PWA**, **Windows Desktop App (`BayanStudio-Setup.exe`)**, and **Signed Android App (`BayanStudio-Android.apk` & `.aab`)**.

> **Zero Paid Infrastructure:** No paid hosting, no paid AI API keys, no paid databases, no credit cards, and zero video uploads to any developer server. Every user's own browser, laptop, or phone runs Whisper speech recognition, neural translation + scholarly glossary, live caption styling, and H.264/AAC MP4 burn-in locally.

---

## Four Distributions — One Unified Architecture

| Platform | Artifact / Access | AI & Video Engine | Operating Cost |
|---|---|---|---|
| **Public Website** | Cloudflare Pages Free (`https://bayan-studio.pages.dev`) + GitHub Pages mirror | On-Device `@huggingface/transformers` (WebGPU + WASM fallback) + WebCodecs H.264/AAC `mp4-muxer` + Native Browser HarfBuzz RTL | **\$0 / month** (unlimited static bandwidth) |
| **Installable PWA** | Chrome / Edge **Install App** (`manifest.webmanifest` + `sw.js`) | Cached offline app shell + persistent Cache API (`transformers-cache`) + IndexedDB project workspace | **\$0** |
| **Windows Desktop** | `dist-desktop/BayanStudio-Setup.exe` (`87.44 MB`, x64 NSIS) | Standalone Electron 35 desktop app (zero PowerShell/Uvicorn needed) + automatic silent detection of optional local Python/FFmpeg QSV turbo engine | **\$0** (GitHub Releases) |
| **Android App** | `dist-android/BayanStudio-Android.apk` (`3.33 MB` signed) + `.aab` (`3.15 MB`) | Capacitor 7 native Android app (`com.bayanstudio.app`) with Gallery import, on-device AI tiers, and native Share Video | **\$0** (GitHub Releases; no \$25 Play fee) |

---

## Core Video Workflow (All Platforms)

1. **Upload Video (`MP4`, `MOV`, `WebM`, `MKV`, or audio)** — stays 100% on your device.
2. **Device-Aware AI Tier Selection:**
   - **Lightweight Mode (`~154 MB`):** `Whisper Tiny` (`41.6 MB`) + `Opus-MT Ar->En` (`112.2 MB`) — fits weak 4 GB Android phones.
   - **Balanced Mode (`~352 MB` Default):** `Whisper Small` (`240.2 MB`) + `Opus-MT Ar->En` (`112.2 MB`, auto-switches to `NLLB-200` for non-Arabic pairs) — ideal for laptops & modern phones.
   - **High Accuracy Mode (`~1.4 GB`):** `Whisper Large v3 Turbo` (`q4f16` WebGPU) + `NLLB-200 600M` (`869.7 MB`, 200 languages & 5 Arabic dialects).
3. **Scholarly Terminology & Hijri Glossary:** Automatically preserves Islamic/historical names and dates (`Imam Ibn Taymiyyah`, `Harran`, `661 AH`, `the Noble Qur'an`) plus custom user terms.
4. **Live Video Caption Editor & Timeline:** WYSIWYG overlay, 6 platform presets (`YouTube Clean`, `TikTok Karaoke`, `Shorts Pill`, `Documentary Editorial`, `Lecture Bilingual`, `Educational Clarity`), 18 style controls, CPS readability badges, split/merge/add/delete, find & replace, undo/redo.
5. **Real Burned-In MP4 Export:** Hardware-accelerated WebCodecs H.264 + AAC (`mp4-muxer`) on Web/PWA/Android/Desktop, or native Intel Quick Sync `h264_qsv` + FFmpeg `libass` HarfBuzz (`~9.2×` real-time) when running with the optional local turbo backend (`START_BAYAN_STUDIO.bat`).

---

## Documentation Suite

### v4 Public, Zero-Cost & Multi-Platform Guides
- [FREE_DEPLOYMENT_RESEARCH.md](docs/FREE_DEPLOYMENT_RESEARCH.md) — Verified official comparison of Cloudflare Pages, GitHub Pages, Netlify, Vercel, R2, Hugging Face Hub, GitHub Releases, and Google Play.
- [FREE_TIER_LIMITATIONS.md](docs/FREE_TIER_LIMITATIONS.md) — Honest infrastructure limits, mobile RAM bounds, and model licenses.
- [DISTRIBUTED_AI_ARCHITECTURE.md](docs/DISTRIBUTED_AI_ARCHITECTURE.md) — Real measured ONNX Whisper/Opus-MT/NLLB benchmarks, WebGPU/WASM fallback, and WebCodecs burn-in design.
- [PUBLIC_DEPLOYMENT_GUIDE.md](docs/PUBLIC_DEPLOYMENT_GUIDE.md) — Cloudflare Pages (`_headers`, COOP/COEP) & GitHub Pages deployment steps.
- [PWA_INSTALLATION_GUIDE.md](docs/PWA_INSTALLATION_GUIDE.md) — Android/Desktop PWA install and 3-level offline readiness guide.
- [WINDOWS_APP_GUIDE.md](docs/WINDOWS_APP_GUIDE.md) — Tauri vs. Electron evaluation and `BayanStudio-Setup.exe` build/install guide.
- [ANDROID_INSTALLATION_GUIDE.md](docs/ANDROID_INSTALLATION_GUIDE.md) — Signed APK/AAB build, Pixel 7 emulator validation, and free direct install guide.
- [PRIVACY_AND_DATA_FLOW.md](docs/PRIVACY_AND_DATA_FLOW.md) — Verified local data flow, external network inventory, and security headers.
- [RELEASE_AND_UPDATE_GUIDE.md](docs/RELEASE_AND_UPDATE_GUIDE.md) — Multi-platform versioning, SHA-256 verification, and free GitHub Releases workflow.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Upstream open-source software and AI model licenses.

### v3 Engine Research, Benchmarks & Quality Reports
- [COMPETITOR_RESEARCH.md](docs/COMPETITOR_RESEARCH.md) · [AI_MODEL_COMPARISON.md](docs/AI_MODEL_COMPARISON.md) · [VIDEO_RENDERING_ARCHITECTURE.md](docs/VIDEO_RENDERING_ARCHITECTURE.md) · [CAPTION_QUALITY_REPORT.md](docs/CAPTION_QUALITY_REPORT.md) · [TRANSLATION_QUALITY_REPORT.md](docs/TRANSLATION_QUALITY_REPORT.md) · [FINAL_PRODUCT_GAP_ANALYSIS.md](docs/FINAL_PRODUCT_GAP_ANALYSIS.md) · [REVERSE_ENGINEERING_REPORT.md](docs/REVERSE_ENGINEERING_REPORT.md)

---

## Local Development & Optional Native Turbo Mode

```powershell
# Optional local high-speed Python/FFmpeg QSV backend (Windows)
.\START_BAYAN_STUDIO.bat

# Build static Web/PWA bundle (~812 KB, Cloudflare Pages ready)
cd frontend && npm.cmd run build

# Build standalone Windows installer (dist-desktop/BayanStudio-Setup.exe)
cd desktop && $env:CSC_IDENTITY_AUTO_DISCOVERY='false' && npm.cmd run build:win
```
