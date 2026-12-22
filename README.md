# Bayan Studio

[![Live Web Studio](https://img.shields.io/badge/Live%20Web%20Studio-bayan--studio.pages.dev-EC6A45?style=flat-square)](https://bayan-studio.pages.dev/)
[![Latest Release](https://img.shields.io/badge/Release-v8.4.0-161513?style=flat-square)](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.4.0)
[![Source License: MIT](https://img.shields.io/badge/Source%20Code-MIT-blue?style=flat-square)](LICENSE)

**Bayan Studio** is a cross-platform AI video captioning, multilingual subtitle translation, and local burned-in MP4 export studio for **Web**, **Installable PWA**, **Windows x64 (`Electron 45.8.2` direct installer & Microsoft Store MSIX)**, and **Android (`Capacitor 7 + AndroidX Media3 1.5.1`)**, with an optional local Python/FFmpeg desktop backend.

- **Live Website:** [https://bayan-studio.pages.dev/](https://bayan-studio.pages.dev/)
- **Web Studio:** [https://bayan-studio.pages.dev/studio/](https://bayan-studio.pages.dev/studio/)
- **Releases & Checksums:** [GitHub Releases (`v8.4.0`)](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.4.0) · [All Releases](https://github.com/ShuvoRahmanShuv/bayan-studio/releases)
- **Source Code License:** **MIT** ([LICENSE](LICENSE)) — **original Bayan Studio-owned source code only** ([docs/LICENSE_SCOPE.md](docs/LICENSE_SCOPE.md)). Third-party dependencies, fonts, media/audio, documentation/branding unless separately authorized, hosted APIs, and optional runtime-downloaded AI weights (including Meta's non-commercial **CC-BY-NC-4.0** NLLB-200) retain their original licenses and are **not** relicensed under MIT ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

---

## Interface Preview

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://bayan-studio.pages.dev/"><img src="./docs/assets/bayan-home-v8.jpg" alt="Bayan Studio landing page with bilingual subtitle preview and waveform assembly" width="100%" /></a>
      <br /><sub><strong>Landing &amp; Signal Stage</strong> — Bilingual subtitle preview and waveform assembly</sub>
    </td>
    <td width="50%" align="center">
      <a href="https://bayan-studio.pages.dev/studio/"><img src="./docs/assets/bayan-studio-ui-v8.jpg" alt="Bayan Studio workstation showing multi-provider AI routing and consent controls" width="100%" /></a>
      <br /><sub><strong>Studio Workstation</strong> — Multi-provider AI engine selector and consent gate</sub>
    </td>
  </tr>
</table>

---

## Why Bayan Studio Exists

Many video subtitling tools either lock **Bangla (`বাংলা`, `bn-BD`)**, **Arabic (MSA & dialects)**, **Urdu**, and **Persian** workflows behind paid cloud subscriptions or upload full user video files to remote servers. Conversely, purely browser-local AI models require downloading hundreds of megabytes to gigabytes of weights and run poorly on low-memory (3–4 GB RAM) Android devices common across South Asia and the Middle East.

Bayan Studio focuses on practical language accessibility for Bangla-speaking communities and multilingual creators through four engineering choices:

1. **Zero video upload:** Original video files, frame decoding, caption editing, and final burned-in H.264/AAC MP4 rendering remain local on the user's device across all platforms.
2. **Low-RAM mobile viability:** On phones and browsers, only compact extracted mono audio chunks (`<= 60 s`) are sent over HTTPS to a free-tier multi-provider Cloudflare Worker router (0 MB local AI model RAM required on 3–4 GB Android devices).
3. **Bangla (`bn-BD`) and RTL script reliability:** Enforces Unicode script validation to catch silent LLM language drift (such as returning English or Devanagari when Bangla is requested), validates **100% per-segment translation completeness** (no silent copying of source text as a fake translation), preserves HarfBuzz/ICU BiDi cursive shaping across DOM preview, WebCodecs Canvas, AndroidX Media3, and FFmpeg/`libass`, and keeps caption background geometry independent of font stroke/shadow styling.
4. **Free core access & offline desktop option:** Guest Mode provides **30 min/day** and Free Accounts provide **60 min/day** (UTC midnight / `06:00 AM BST` reset, with zero paid fallbacks). Desktop users with `>= 8 GB` RAM can switch to **Desktop Local AI Mode** (browser WebGPU/WASM via Transformers.js or local Python `faster-whisper` + CTranslate2 + FFmpeg).

---

## Supported Platforms (`v8.4.0`, Android `versionCode 840`, MSIX `8.4.0.0`)

| Platform | Distribution / Runtime | AI Execution | Local Video Export Engine |
| --- | --- | --- | --- |
| **Web & Installable PWA** | [bayan-studio.pages.dev](https://bayan-studio.pages.dev/) (`manifest.webmanifest`, `sw.js`) | Cloud AI Router (default) + optional Browser ONNX (`@huggingface/transformers`) | WebCodecs H.264/AAC + `mp4-muxer` (or `MediaRecorder` fallback) + `.ass`/`.vtt`/`.srt`/`.txt` |
| **Windows x64 (Direct `.exe`)** | [BayanStudio-Setup.exe](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/BayanStudio-Setup.exe) (Electron `45.8.2` NSIS, `117.3 MB`) | Cloud AI Router, Browser ONNX, or auto-detected local Python sidecar | WebCodecs H.264/AAC or optional local FFmpeg (`h264_qsv`/`libx264` + `libass`) |
| **Windows x64 (Microsoft Store)** | [Microsoft Store (`9MZNZZ27GZFW`)](https://apps.microsoft.com/detail/9MZNZZ27GZFW) — live Store serves `8.2.0.0`; Submission 2 (`8.4.0.0` MSIX) submitted `2026-12-22`, in certification | Cloud AI Router or Browser ONNX | WebCodecs H.264/AAC + `.ass`/`.vtt`/`.srt`/`.txt` |
| **Android (`minSdk 23`, `targetSdk 35`)** | [BayanStudio-Android.apk](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/BayanStudio-Android.apk) (`8.4 MB`) · [`.aab`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/BayanStudio-Android.aab) (Capacitor 7) | Cloud AI Router via native `ContentResolver` + `MediaExtractor` chunking (0 MB JS heap) | Hardware-accelerated AndroidX Media3 `Transformer` (`1.5.1`) + OpenGL ES `BayanSubtitleOverlay` |
| **Optional Local Desktop Backend** | `backend/` (`START_BAYAN_STUDIO.bat`, FastAPI + Uvicorn) | Local `faster-whisper` (CTranslate2 `int8` CPU) + optional NLLB-200 (`CC-BY-NC-4.0`) | FFmpeg (`h264_qsv` / `libx264`) + `libass` / HarfBuzz / FriBidi |

Every GitHub Release includes [`SHA256SUMS.txt`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/SHA256SUMS.txt) and [`RELEASE_MANIFEST.json`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/RELEASE_MANIFEST.json) for integrity verification.

---

## Core Features

- **Independent Source & Target Languages:**
  - *Speech Recognition Sources:* Auto-detect, Arabic (MSA, Egyptian, Gulf, Levantine, Moroccan), Bangla (`bn`), Urdu (`ur`), Persian/Farsi (`fa`), Hindi (`hi`), English (`en`), Turkish (`tr`), Indonesian (`id`), Malay (`ms`), French (`fr`), Spanish (`es`), and German (`de`).
  - *Translation Targets:* **Bangla (`বাংলা`, `bn-BD`)**, English (`en`), Arabic (`ar`), Urdu (`ur`), Persian (`fa`), Hindi (`hi`), Turkish (`tr`), Indonesian (`id`), French (`fr`), Spanish (`es`), and German (`de`).
- **Translation Completeness & Script Validation:** Strict Unicode script verification rejects untranslated English or Devanagari drift on Bangla targets, runs up to 2 targeted recovery passes for missing cues, preserves completed ASR transcripts as `partial_translation` rather than discarding work, and offers 1-click `#retry-missing-translations-btn`.
- **Precision Cue Editor:** `0.01 s` timing step, word-timing preservation/rescaling, manual-edit preservation across re-runs, inline single-segment AI re-translation (`POST /v1/translate-segments`), and target-scoped glossary filtering.
- **Independent Caption Background Controls:** Enable/disable toggle, color, `0–100%` opacity, X/Y padding, corner radius, 5 quick presets, global vs. per-caption override, and undo/redo synchronized across DOM preview, WebCodecs Canvas, Android Media3, FFmpeg/`libass`, and `.ass`/`.vtt` exports.
- **Customer-First Daily Quotas:** `30 min/day` Guest (no account required) and `60 min/day` Free Account, atomic Reserve → Settle/Refund accounting (failed jobs and retries cost `0 s`), concurrency locks, and zero paid fallbacks.
- **Single-Source Versioning & Safe Updates:** Root `version.json` drives `scripts/sync-version.mjs` across Web, PWA (`bayan-studio-shell-v8.4.0`), Worker, Android (`840`), Electron, Store MSIX (`8.4.0.0`), and Python backend, with non-disruptive update banners and Store Policy 10.2.2 compliance.

---

## Technical Architecture

```text
Web / PWA (Cloudflare Pages, 27 static SEO pages + /studio/)
Windows Desktop (Electron 45.8.2, sandbox: true, loopback COOP/COEP)
Android (Capacitor 7 + AndroidX Media3 1.5.1 + WebView)
  [Local video decoding, IndexedDB projects, 0.01s cue editor, local H.264/AAC MP4 burn-in]
                 |                                                      |
                 | (Cloud AI Mode: <=60s mono audio chunks ONLY)        | (Optional Desktop Local Mode)
                 v                                                      v
Cloudflare Worker API (`worker/`, v8.4.0)                   Local ONNX (Transformers.js) OR
  - Multi-provider AI router + KV circuit breakers          Local Python Sidecar (`backend/`)
    (Groq -> CF Workers AI ZDR -> Azure F0 standby            - faster-whisper + CTranslate2 int8
     -> opt-in Gemini / OpenRouter :free)                     - FFmpeg + libass CPU/QSV burn-in
  - Per-segment translation completeness validator
  - D1 (`0001`, `0002`, `0003` migrations): quotas, jobs,
    job_owners, 15m idempotency cache, PBKDF2 accounts,
    opt-in subtitle sync (<=256 KB), security_audit_logs
  - KV: hourly burst counters + circuit-breaker cooldowns
  - R2 object storage: DISABLED (videos never uploaded)
```

---

## AI Provider & Failover Architecture

Full details live in [docs/AI_PROVIDER_FAILOVER.md](docs/AI_PROVIDER_FAILOVER.md). Key invariants:

| Stage | Authorized Zero-Data-Retention Chain (`Auto`) | Optional Explicit-Consent Chain | Prohibited |
| --- | --- | --- | --- |
| **Speech Recognition (ASR)** | 1. Groq Whisper (`whisper-large-v3-turbo` / `v3`) → 2. Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo` → `@cf/openai/whisper`) → 3. Azure Speech F0 (standby when configured) | 4. Google Gemini 3.5 Transcribe (requires explicit consent header) | OpenRouter (text-only); paid/unconsented endpoints |
| **Translation (MT)** | Bangla/Urdu/Persian/Turkish: Groq (`qwen/qwen3.8-27b` / `llama-3.3-70b`) → Cloudflare ZDR (`llama-3.3-70b` / `mistral-small-3.1`); English: Cloudflare ZDR (`llama-4-scout`) → Groq (`gpt-oss-120b`) | Gemini Flash-Lite (explicit consent) → OpenRouter `:free` models (explicit consent, 45/50 RPD guard) | Silent paid fallbacks; target-language overrides |

`worker/src/providers/circuitBreaker.ts` tracks HTTP `429` (`Retry-After`), `quota_exhausted`, `temporary_5xx`/`timeout`, and `auth_error` states in KV (`cb:open:<providerId>`) while isolating personal BYOK failures so they never trip shared circuits. Every response exposes `diagnostic_id`, actual providers/models used, and structured `fallback_events[]` without logging media or transcripts.

---

## Local vs. Cloud Processing

| Dimension | Cloud AI Mode (Default) | Browser Local AI (Optional) | Local Python Sidecar (Optional) |
| --- | --- | --- | --- |
| **Target Hardware** | Any browser & 3–4 GB RAM Android phones | Desktop / laptop (`>= 8 GB RAM`, WebGPU or WASM) | Windows / desktop PC (`>= 8 GB RAM`, CPU `int8` + FFmpeg) |
| **Local Model Download** | `0 MB` | `42 MB` – `870 MB` (cached in `transformers-cache`) | `75 MB` – `1.55 GB` (cached in `models/`) |
| **Works Fully Offline?** | Editing & MP4 export work locally; ASR/MT needs API | Yes once cached (`Strict Offline Mode`) | Yes once cached (`BAYAN_OFFLINE_MODE=true`) |
| **ASR Engines** | Groq, Cloudflare Whisper Turbo, Azure F0 standby, opt-in Gemini | ONNX Whisper (`tiny`, `small`, `large-v3-turbo` — MIT) | `faster-whisper` (`tiny`..`large-v3-turbo` — MIT) |
| **Translation Engines** | Groq, Cloudflare ZDR, opt-in Gemini / OpenRouter `:free` | `Opus-MT ar→en` (Apache-2.0 / CC-BY-4.0) or `NLLB-200 600M` (**CC-BY-NC-4.0**) | `NLLB-200 600M` / `1.3B` CT2 `int8` (**CC-BY-NC-4.0**) |
| **Paid Fallbacks** | Never (returns `HTTP 429` at free ceiling) | None | None |

---

## Privacy & Security Boundaries

Full technical documentation lives in [docs/PRIVACY_AND_DATA_FLOW.md](docs/PRIVACY_AND_DATA_FLOW.md), [docs/SECURITY_THREAT_MODEL.md](docs/SECURITY_THREAT_MODEL.md), and [SECURITY.md](SECURITY.md).

- **Local video & export boundary:** Original videos and rendered MP4s never leave the user's device; Cloudflare R2 is disabled.
- **Consent gates:** Training-eligible free providers (**Google Gemini Free** and **OpenRouter `:free`**) are disabled by default and blocked server-side unless explicit opt-in consent is supplied.
- **Session-only BYOK:** Personal API keys remain in browser `sessionStorage`, travel via `X-Bayan-BYOK-*` headers, and are never persisted in D1/KV, logged, or cached.
- **Hardened API & clients:** HMAC-SHA256 server-signed guest tokens, CSRF `Origin` + `X-Bayan-Requested-With` verification, `job_owners` IDOR guards, binary audio magic-byte validation (`415`), sliding-window rate limits & lockouts, PBKDF2-SHA256 (100k) accounts with self-service export & cascading deletion, scoped COOP/COEP on `/studio*`, CSP + HSTS, Electron `45.8.2` with `sandbox: true` and loopback DNS-rebinding `Host` guard, and Android `allowBackup="false"` / `usesCleartextTraffic="false"` / scoped `FileProvider`.
- **Non-PII telemetry:** `POST /v1/events` accepts only allowlisted event names with truncated SHA-256 hashes — zero transcripts, emails, file names, media payloads, or third-party ad trackers.

---

## Installation

### End Users

- **Web / PWA:** Open [https://bayan-studio.pages.dev/studio/](https://bayan-studio.pages.dev/studio/) in a modern desktop or mobile browser and optionally install it as a PWA.
- **Windows Direct Installer (`v8.4.0`):** Download [`BayanStudio-Setup.exe`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/BayanStudio-Setup.exe) (`117.3 MB`) and verify against [`SHA256SUMS.txt`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/SHA256SUMS.txt). See [docs/WINDOWS_APP_GUIDE.md](docs/WINDOWS_APP_GUIDE.md).
- **Windows Microsoft Store:** Install from [Microsoft Store (`9MZNZZ27GZFW`)](https://apps.microsoft.com/detail/9MZNZZ27GZFW). *(Note: Public Store currently serves `8.2.0.0`; Submission 2 for `8.4.0.0` was submitted `2026-12-22` and is in Microsoft certification.)*
- **Android Direct APK (`v8.4.0`, `versionCode 840`):** Download [`BayanStudio-Android.apk`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/BayanStudio-Android.apk) (`8.4 MB`) and verify against [`SHA256SUMS.txt`](https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.4.0/SHA256SUMS.txt). See [docs/ANDROID_INSTALLATION_GUIDE.md](docs/ANDROID_INSTALLATION_GUIDE.md).

Verify checksums in Windows PowerShell:

```powershell
Get-FileHash .\BayanStudio-Setup.exe -Algorithm SHA256
Get-FileHash .\BayanStudio-Android.apk -Algorithm SHA256
```

---

## Development Setup

### Prerequisites

- **Node.js 20+** and **npm** (verified with Node `v24.20.0` / npm `12.2.2`)
- **Python 3.11 or 3.12** + **FFmpeg / ffprobe** on `PATH` (optional `backend/` only)
- **JDK 17–21** + **Android SDK (API 35)** (`mobile/android/` only)

### Build & Run Locally

```powershell
# 1. Frontend (Web, PWA & 27 generated static SEO/docs pages -> frontend/dist)
cd frontend
npm ci
npm run dev      # Dev server
npm run build    # tsc --noEmit + vite build + generate_seo_pages.mjs + validate_seo.mjs

# 2. Cloudflare Worker API (local preview)
cd ..\worker
npm ci
npm run typecheck
npx wrangler dev # Local secrets belong in .dev.vars (never commit)

# 3. Optional local Python/FFmpeg desktop backend
cd ..\backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
cd ..
.\START_BAYAN_STUDIO.bat

# 4. Windows Electron desktop shell (Electron 45.8.2, loads frontend/dist)
cd desktop
npm ci
npm start

# 5. Android Capacitor project
cd ..\mobile
npm ci
npx cap sync android
```

---

## Testing

```powershell
# Cross-platform single-source version parity check
node scripts/sync-version.mjs --check

# Frontend TypeScript check + production bundle + 27-page SEO validator
cd frontend; npm run build

# Cloudflare Worker TypeScript check
cd ..\worker; npm run typecheck

# Electron desktop syntax verification
node --check ..\desktop\main.cjs
node --check ..\desktop\preload.cjs

# Python backend unit & API integration tests (12 tests including FFmpeg MP4 export)
cd ..\backend; .\.venv\Scripts\pytest.exe -v

# Android Java compilation & Gradle unit tests (requires JAVA_HOME + ANDROID_HOME)
cd ..\mobile\android; .\gradlew.bat testDebugUnitTest --no-daemon

# Production dependency vulnerability audit across all 4 JS/TS workspaces
npm --prefix ..\..\frontend audit --omit=dev
npm --prefix ..\..\worker audit --omit=dev
npm --prefix ..\..\desktop audit --omit=dev
npm --prefix ..\..\mobile audit --omit=dev
```

---

## Release & Upgrade Process

All platforms share one authoritative version defined in root `version.json`. See [docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md](docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md):

1. Bump `version.json` and run `node scripts/sync-version.mjs` (validated in CI via `--check`).
2. Run `scripts/build-release-candidates.ps1` to produce Web + Android signed APK/AAB + Windows Electron `45.8.2` NSIS `.exe` + Store MSIX (`0` `elevate.exe`, unsigned for Partner Center) + `SHA256SUMS.txt` + `RELEASE_MANIFEST.json`.
3. Verify preview deployments (`v8-4-preview.bayan-studio.pages.dev` pattern), run regression checks, and confirm checksums before promoting Worker, Pages, GitHub Release, and Microsoft Partner Center submission.

---

## Contributing, Security & Governance

- [CONTRIBUTING.md](CONTRIBUTING.md) — Prerequisites, setup, repository layout, coding standards, PR checklist, and release maintenance.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Contributor Covenant v2.1.
- [SECURITY.md](SECURITY.md) — Private vulnerability disclosure process and security boundaries.
- Issue & PR Templates — `.github/ISSUE_TEMPLATE/` (bug, feature, language/RTL accuracy) and `.github/PULL_REQUEST_TEMPLATE.md`.

**Please report security vulnerabilities privately** via GitHub Private Security Advisories (once enabled on the repository) or through `https://bayan-studio.pages.dev/contact/` — never in public issues.

---

## Licensing & Third-Party Attribution

- **Original Bayan Studio-Owned Source Code ONLY:** Licensed under the **MIT License** — see [LICENSE](LICENSE) (`Copyright (c) 2026 Shuvo Rahman`) and the exact included/excluded path list in [docs/LICENSE_SCOPE.md](docs/LICENSE_SCOPE.md).
- **What Is NOT Covered by MIT:** Third-party libraries and dependencies, 7 SIL OFL fonts, third-party images/media/audio, external AI model weights, hosted cloud AI APIs, third-party development skills (`.agents/skills/`, removed from `main`), documentation/branding/standalone assets unless separately authorized, and any material not owned by the project maintainer retain their original licenses and rights.
- **Third-Party Notices:** See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [docs/oss/LICENSING_AUDIT.md](docs/oss/LICENSING_AUDIT.md).
- **Important Non-Commercial Model Notice (`NLLB-200`):** Optional offline translation models (`Xenova/nllb-200-distilled-600M`, `JustFrederik/nllb-200-distilled-*-ct2-int8`) derive from Meta AI's **NLLB-200**, licensed under **CC-BY-NC-4.0 (Non-Commercial)**. Weights are never committed in Git and download only on explicit Desktop Local AI opt-in. Commercial deployments must exclude NLLB-200.

---

## Release History

| Version | Date | Highlights |
| --- | --- | --- |
| **v8.4.0** | 2026-12-22 | Single-source `version.json` & universal pipeline, `#install` Download Center, Studio Editor scrolling fixes (desktop/touch/Android WebView), Electron `45.8.2` upgrade (12 High Electron + 2 `extract-zip` CVEs resolved), KV circuit breakers, 100% per-segment translation completeness recovery, Store MSIX `8.4.0.0` (Submission 2 in certification), rotated provider secrets. |
| **v8.3.0** | 2026-12-21 | Daily audio quotas (`30 min/day` Guest, `60 min/day` Free Account, `06:00 AM BST` reset), atomic Reserve → Settle/Refund ledger, HMAC signed guest tokens, CSRF, `job_owners` IDOR fix, binary magic-byte validation, CSP/HSTS, Android & Electron sandboxing. |
| **v8.2.0** | 2026-12-16 | Full-page editorial motion choreography, interactive RTL/LTR script assembly stage, interactive Hybrid Privacy SVG schematic, synchronized Web/Windows/Android binaries. |
| **v8.1.1** | 2026-12-16 | Viewport-triggered SVG workflow connector, Step 2 Speech Recognition fix, `360px` mobile header overflow fix. |
| **v8.1.0** | 2026-12-15 | Any-language → Bangla (`bn-BD`) translation with strict Bengali Unicode validation, target-scoped glossary filtering, and independent Caption Background controls across Web, Android Media3, and FFmpeg/`libass`. |
| **v8.0.0** | 2026-12-14 | "Cinema Subtitle Lab" visual system (`DESIGN.md`, `32/32` WCAG AA contrast pairs), lean Android APK media stripping, repeatable cross-platform release script. |
| **v6.2.0** | 2026-12-09 | Multi-provider AI routing (Groq, Cloudflare ZDR, opt-in Gemini/OpenRouter, session-only BYOK), quota guardrails, signed Android & Windows builds. |
| **v6.0.0** | 2026-12-09 | Full-stack Cloudflare Workers + D1 + KV free-tier API architecture. |
| **v5.2.0** | 2026-12-09 | Mobile-first Cloud AI gateway and native AndroidX Media3 `Transformer` MP4 engine. |
| **v5.1.0** | 2026-12-09 | Dual-Track Playhead `B` brand identity and 5 multilingual subtitled demo reels. |
| **v4.0.0** | 2026-12-09 | Initial public release: browser ONNX AI captioning, PWA, Windows Electron, and Android Capacitor builds. |

---

## Documentation Directory

- **Project & Design:** [PROJECT_STATE.md](PROJECT_STATE.md) · [DESIGN.md](DESIGN.md) · [docs/PRIVACY_AND_DATA_FLOW.md](docs/PRIVACY_AND_DATA_FLOW.md) · [docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md](docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md) · [docs/AI_PROVIDER_FAILOVER.md](docs/AI_PROVIDER_FAILOVER.md)
- **Open-Source Readiness & Codex Plan:** [docs/LICENSE_SCOPE.md](docs/LICENSE_SCOPE.md) · [docs/OPEN_SOURCE_IMPACT_AND_USAGE.md](docs/OPEN_SOURCE_IMPACT_AND_USAGE.md) · [docs/CODEX_MAINTAINER_WORKFLOW.md](docs/CODEX_MAINTAINER_WORKFLOW.md) · [docs/oss/LICENSING_AUDIT.md](docs/oss/LICENSING_AUDIT.md) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- **Security & Operations:** [SECURITY.md](SECURITY.md) · [docs/SECURITY_THREAT_MODEL.md](docs/SECURITY_THREAT_MODEL.md) · [docs/SECURITY_AUDIT_REPORT.md](docs/SECURITY_AUDIT_REPORT.md) · [docs/SECURITY_REMEDIATION_LOG.md](docs/SECURITY_REMEDIATION_LOG.md) · [docs/SECURITY_TEST_RESULTS.md](docs/SECURITY_TEST_RESULTS.md) · [docs/INCIDENT_RESPONSE.md](docs/INCIDENT_RESPONSE.md)
- **Platform & QA Reports:** [docs/WINDOWS_APP_GUIDE.md](docs/WINDOWS_APP_GUIDE.md) · [docs/ANDROID_INSTALLATION_GUIDE.md](docs/ANDROID_INSTALLATION_GUIDE.md) · [docs/V8_4_TEST_RESULTS.md](docs/V8_4_TEST_RESULTS.md) · [docs/DOWNLOAD_DISTRIBUTION_REPORT.md](docs/DOWNLOAD_DISTRIBUTION_REPORT.md)
