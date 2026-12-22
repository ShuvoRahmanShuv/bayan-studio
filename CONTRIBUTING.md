# Contributing to Bayan Studio

Thank you for your interest in contributing to **Bayan Studio**. This project is a cross-platform video captioning, multilingual subtitle translation, and local burned-in MP4 export studio focused on accurate **Bangla (`bn-BD`)**, **Arabic (MSA & dialects)**, **Urdu**, **Persian**, and world-language workflows across Web, PWA, Windows, and Android.

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

---

## High-Value Areas for Contributions

1. **Multilingual & Script Quality:** Improving Arabic dialect handling, Bangladeshi Bangla (`bn-BD`) phrasing, Urdu/Persian RTL shaping, Unicode script validation (`worker/src/providers/types.ts`, `backend/app/script_validator.py`), and target-scoped domain glossaries (`frontend/src/engine/glossary.ts`).
2. **Subtitle Timing & Rendering:** Enhancing word-level timing synchronization, balanced line-wrapping (`frontend/src/engine/subtitleSync.ts`), WebCodecs MP4 burn-in (`frontend/src/engine/videoBurnIn.ts`), AndroidX Media3 overlays (`mobile/android/app/src/main/java/com/bayanstudio/app/BayanSubtitleOverlay.java`), and FFmpeg/`libass` rendering (`backend/app/ass_renderer.py`).
3. **Reliability & Low-RAM Mobile Support:** Circuit-breaker edge cases (`worker/src/providers/circuitBreaker.ts`), translation completeness recovery, audio chunking reliability, and physical device testing on 3–6 GB RAM Android devices.
4. **Automated Tests:** Expanding unit and integration tests for TypeScript subtitle utilities, Cloudflare Worker routing/validation, Android Media3 overlay unit tests, and accessibility checks.
5. **Documentation & Bug Reports:** Clear reproduction steps for browser, OS, font-rendering, scrolling, or export bugs.

---

## Repository Structure

| Directory | Stack | Purpose |
| --- | --- | --- |
| `frontend/` | TypeScript, Vite 6, WebCodecs, Transformers.js | Public website, **27** generated static SEO/docs pages, Installable PWA, and `/studio/` editor. |
| `worker/` | TypeScript, Cloudflare Workers, D1, KV | Multi-provider Cloud AI router, KV circuit breakers, daily quota ledger, security guards, optional accounts, opt-in subtitle sync, and allowlisted funnel counters. |
| `desktop/` | Electron `45.8.2`, electron-builder | Standalone Windows desktop shell (`sandbox: true`) with loopback COOP/COEP server and optional Python sidecar detection. |
| `mobile/` | Capacitor 7, AndroidX Media3 `1.5.1` (Java) | Native Android app with zero-JS-heap `ContentResolver` audio chunking and hardware-accelerated Media3 MP4 export. |
| `backend/` | Python 3.11–3.12, FastAPI, faster-whisper, CTranslate2, FFmpeg | Optional local offline desktop turbo server and Python test/benchmark suite. |
| `scripts/` | Node.js, PowerShell | Single-source version synchronization (`sync-version.mjs`) and cross-platform release candidate build pipeline (`build-release-candidates.ps1`). |

---

## Local Development Setup

### Prerequisites

- **Node.js 20+** and **npm** (verified on Node `v24.20.0` / npm `12.2.2`) for `frontend/`, `worker/`, `desktop/`, and `mobile/`.
- **Python 3.11 or 3.12** and **FFmpeg / ffprobe** on `PATH` (only required for `backend/`).
- **JDK 17–21** and **Android SDK (API 35)** (only required for `mobile/android/`).

### 1. Frontend (Web, PWA & Studio)

```bash
cd frontend
npm ci
npm run dev       # Local Vite dev server
npm run build     # Typecheck (tsc --noEmit) + Vite build + 27-page SEO generator & validator
```

### 2. Cloudflare Worker API

```bash
cd worker
npm ci
npm run typecheck
npx wrangler dev  # Local Worker preview (configure local secrets via .dev.vars; never commit secrets)
```

D1 migrations live in `worker/migrations/` (`0001_v6_init.sql`, `0002_v7_accounts_billing_analytics.sql`, `0003_v83_daily_quotas_security.sql`) and are strictly additive.

### 3. Optional Local Python Backend & Tests

```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -v
```

### 4. Windows Desktop Shell (Electron `45.8.2`)

```bash
cd desktop
npm ci
node --check main.cjs
node --check preload.cjs
npm start         # Launches Electron against frontend/dist/
```

### 5. Android App (Capacitor + Gradle)

```bash
cd mobile
npm ci
npx cap sync android
cd android
# Linux/macOS: ./gradlew testDebugUnitTest
# Windows PowerShell: .\gradlew.bat testDebugUnitTest --no-daemon
```

---

## Pull Request & Engineering Standards

1. **Fork & Branch:** Fork the repository and create a focused branch (`fix/...`, `feat/...`, `docs/...`) from `main`.
2. **Version Parity:** Do not edit version numbers manually across individual manifests. Update root `version.json` and run `node scripts/sync-version.mjs` (validated by `node scripts/sync-version.mjs --check`).
3. **Design & Accessibility Guardrails:** Read [DESIGN.md](DESIGN.md) before modifying UI styles, colors, typography, RTL spacing, or motion. Maintain WCAG AA contrast (`>= 4.5:1`), `prefers-reduced-motion` support, and zero horizontal overflow at `360px`–`1440px`.
4. **Privacy Boundaries:** Never upload user video files to remote servers, never store or log user BYOK keys, and never bypass opt-in consent gates for training-eligible providers (Google Gemini Free / OpenRouter `:free`). See [docs/PRIVACY_AND_DATA_FLOW.md](docs/PRIVACY_AND_DATA_FLOW.md).
5. **Zero Paid Fallbacks:** Never introduce automatic fallback to paid cloud APIs or unguarded paid model identifiers.
6. **Licensing & Provenance:**
   - Original source code contributions to Bayan Studio are accepted under the repository's [MIT License](LICENSE) (scoped to original Bayan Studio-owned source code only; see [docs/LICENSE_SCOPE.md](docs/LICENSE_SCOPE.md)).
   - Third-party libraries, fonts, media/audio, AI model weights, and standalone assets retain their own upstream licenses.
   - **Do not** commit proprietary assets, unlicensed third-party files, API keys, `.env` files, or Android keystores.
   - **Do not** commit AI model weight files (`.onnx`, `.bin`, `.gguf`) or non-commercial (`CC-BY-NC`) code into Git. If you add a new dependency, verify its license is compatible and update [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
7. **Verify Before Opening a PR:** Run the relevant build and test checks for every workspace you modified and paste exact commands and observed results in your PR description.

---

## How Releases Are Maintained

All releases across Web, PWA, Android (APK/AAB), Windows Direct (`.exe`), Microsoft Store (`.msix`), and Worker API derive from root `version.json` via `scripts/sync-version.mjs` and `scripts/build-release-candidates.ps1`. See [docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md](docs/CROSS_PLATFORM_RELEASE_ARCHITECTURE.md). Native artifacts ship with `SHA256SUMS.txt` and `RELEASE_MANIFEST.json`, and production promotions are performed solely by the primary maintainer after preview verification.

---

## Reporting Bugs or Language Accuracy Issues

Please use the structured issue templates under `.github/ISSUE_TEMPLATE/`:

- **Bug Report:** Include platform (Web / PWA / Windows / Android), version, OS/browser, AI mode (Cloud AI vs Local AI), and minimal steps to reproduce.
- **Language / RTL / Script Accuracy Issue:** Include source language/dialect, target language, provider/model used, expected native-script rendering or phrasing, and observed output.
- **Feature Request:** Use `.github/ISSUE_TEMPLATE/feature_request.yml`.
- **Security Issues:** Do **not** open a public issue. Follow [SECURITY.md](SECURITY.md).
