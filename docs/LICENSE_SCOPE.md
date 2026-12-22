# Bayan Studio — MIT License Scope & Exclusions

**Effective Date:** `2026-12-22`  
**Owner / Copyright Holder:** Shuvo Rahman (`Copyright (c) 2026 Shuvo Rahman`)  
**Root License File:** [`LICENSE`](../LICENSE) (Standard OSI **MIT License**)  
**Third-Party Attribution:** [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)

> **Critical Notice:** Bayan Studio's root [`LICENSE`](../LICENSE) grants MIT permissions **solely for original Bayan Studio-owned source code** listed in Section 1 below. **It does NOT relicense any third-party library, font, media file, AI model weight, hosted API, development skill, or external asset under MIT.**

---

## 1. Included Paths (Original Bayan Studio-Owned Source Code ONLY)

Subject to the exclusions in Section 2, the MIT License applies **only** to original source code authored for Bayan Studio in the following paths:

| Path | Description |
| --- | --- |
| `frontend/src/**` | Original TypeScript application code, caption engine, styling, motion logic, and studio UI |
| `frontend/index.html`, `frontend/studio/index.html` | Original web application HTML entry points |
| `frontend/public/sw.js`, `frontend/public/manifest.webmanifest`, `frontend/public/_headers` | Original PWA service worker, web app manifest, and HTTP header configuration |
| `frontend/scripts/**` | Original static page generation and SEO validation scripts |
| `worker/src/**` | Original Cloudflare Worker API, AI provider router, circuit breakers, quota ledger, auth, and security modules |
| `worker/migrations/**` | Original Cloudflare D1 SQL schema migrations (`0001`–`0003`) |
| `desktop/main.cjs`, `desktop/preload.cjs` | Original Electron main and preload process scripts |
| `mobile/android/app/src/main/java/com/bayanstudio/app/**` | Original Android Capacitor plugin (`BayanMediaPlugin.java`), `MainActivity.java`, and Media3 subtitle overlay (`BayanSubtitleOverlay.java`) |
| `backend/app/**` | Original Python FastAPI/FFmpeg local backend source code |
| `backend/tests/test_core_logic.py`, `backend/tests/test_api_workflow.py` | Original Python automated unit and API workflow tests |
| `scripts/sync-version.mjs`, `scripts/build-release-candidates.ps1`, `START_BAYAN_STUDIO.bat` | Original build, version-sync, and launcher scripts |
| `.github/workflows/**`, `.github/ISSUE_TEMPLATE/**`, `.github/PULL_REQUEST_TEMPLATE.md` | Original CI workflow definitions and repository templates |

All five package manifests (`frontend/package.json`, `worker/package.json`, `desktop/package.json`, `mobile/package.json`, and `backend/pyproject.toml`) declare `MIT` to match the original source code inside those workspaces. Third-party dependencies resolved by those manifests remain under their own upstream licenses.

---

## 2. Explicitly Excluded Material (NOT Covered by MIT)

The MIT grant in [`LICENSE`](../LICENSE) **does not apply** to any of the following:

1. **Third-party libraries and dependencies:** All npm packages (`node_modules/`), Python distributions (e.g., `faster-whisper`, `av`/LGPL FFmpeg wheels, `edge-tts`), Android Gradle/Maven artifacts (`androidx.media3`, `com.google.guava`, `gradle-wrapper.jar`), Electron/Chromium/Node.js binaries, and external CLI tools (`ffmpeg`, `ffprobe`, `libass`). Each retains its own upstream license listed in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).
2. **Third-party fonts and typography:** All 7 Google Fonts families (`Amiri`, `IBM Plex Mono`, `IBM Plex Sans Arabic`, `Instrument Sans`, `Newsreader`, `Noto Naskh Arabic`, `Noto Sans Bengali`), governed by **SIL Open Font License 1.1 (OFL-1.1)**.
3. **Third-party images, media, and audio:** Including `frontend/public/media/demo1..demo5.{mp4,webm}` (spoken narration generated via `edge-tts` / Microsoft Edge neural TTS; see Phase 4 replacement review) and any external media assets.
4. **External AI model weights and model downloads:** None are committed in Git; weights downloaded at runtime (`OpenAI Whisper` MIT, `Helsinki-NLP/opus-mt-ar-en` Apache-2.0 / CC-BY-4.0, etc.) remain governed exclusively by their upstream licenses.
5. **Meta NLLB-200 (`CC-BY-NC-4.0` — Non-Commercial):** `Xenova/nllb-200-distilled-600M` and `JustFrederik/nllb-200-distilled-*-ct2-int8` are **NOT open-source (non-OSI) and NOT MIT-licensed**. They are strictly non-commercial and must be excluded from commercial deployments.
6. **Hosted AI services and APIs:** Groq Cloud API, Cloudflare Workers AI, Microsoft Azure AI Speech F0, Google Gemini API, and OpenRouter `:free` endpoints are governed by their respective provider Terms of Service and upstream model licenses.
7. **Third-party skills and development resources:** The `.agents/skills/` directory (`329` files across `motionmaxxing`, `apple-design-hig`, `unslop`, `emilkowalski/skills`, and `reanimate`, including non-OSI GSAP `3.12.5` and reproduced Apple HIG pages) was removed from `main` HEAD in commit `7ac3896` and is excluded from MIT.
8. **Documentation, branding, and standalone assets (unless separately authorized):** Project documentation (`docs/`, `README.md`, `DESIGN.md`, `PROJECT_STATE.md`), brand marks/trademarks ("Bayan Studio", Dual-Track Playhead `B` logos/icons in `frontend/public/brand/`, `frontend/public/icons/`, `desktop/icon.ico`, Android `ic_launcher*`/`splash.png`), and standalone marketing/demo assets are **excluded** from the MIT source-code grant unless separately authorized in writing by the copyright holder.
9. **Any other material not owned by Shuvo Rahman.**

---

## 3. Relationship to `THIRD_PARTY_NOTICES.md`

- [`LICENSE`](../LICENSE) — Standard unmodified OSI MIT text (enables GitHub Licensee recognition).
- [`docs/LICENSE_SCOPE.md`](LICENSE_SCOPE.md) — Defines exact included source-code paths and exclusions.
- [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) — Lists upstream licenses, copyright notices, and commercial restrictions for third-party libraries, fonts, hosted APIs, and AI models.

If any conflict appears between a package manifest badge/field and an upstream dependency or asset license, the upstream license governs that third-party material.
