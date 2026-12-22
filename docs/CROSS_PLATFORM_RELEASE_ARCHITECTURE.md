# Bayan Studio — Cross-Platform Release Architecture (V8.4)

## 1. Single Source of Truth (`version.json`)
All platform versions derive from root `version.json` via `node scripts/sync-version.mjs`:

| Platform Surface | Synchronized Artifact / Config | Format (`V8.4`) |
| --- | --- | --- |
| **Root Source** | `version.json` | `8.4.0` / `840` / `8.4.0.0` |
| **Public Website & Studio** | `frontend/package.json`, `frontend/src/version.ts`, `frontend/public/version.json`, SEO pages | `8.4.0` |
| **Installable PWA** | `frontend/public/manifest.webmanifest`, `frontend/public/sw.js` (`bayan-studio-shell-v8.4.0`) | `8.4.0` |
| **Cloudflare Worker API** | `worker/package.json`, `worker/wrangler.toml` (`API_VERSION`), `GET /v1/version` | `8.4.0` |
| **Android (APK + AAB)** | `mobile/package.json`, `mobile/android/app/build.gradle` (`versionCode`, `versionName`) | `8.4.0` (`840`) |
| **Windows Direct (`.exe`)** | `desktop/package.json` → dynamically imported by `desktop/main.cjs` & `preload.cjs` | `8.4.0` |
| **Microsoft Store (MSIX)** | `scripts/build-msix.ps1 -Mode Store` + `desktop/store/partner-center-identity.json` | `8.4.0.0` (`x64`) |
| **Optional Local Python Backend** | `backend/app/main.py` (`FastAPI(version=...)`) | `8.4.0` |

## 2. Universal Build Pipeline (`scripts/build-release-candidates.ps1`)
Every user-facing update executes one repeatable pipeline:
1. **Preflight Parity Gate:** Runs `node scripts/sync-version.mjs --check` (aborts immediately on any drift).
2. **Web + PWA + 27 SEO Pages:** Runs `frontend` `npm run build` (`tsc --noEmit`, Vite, `generate_seo_pages.mjs`, `validate_seo.mjs`), then deploys to Cloudflare Pages preview branch (or `main` only with `-PromoteProduction`).
3. **Android Release Binaries:** Runs `npx cap sync android`, strips marketing `/media/` videos to keep APK lean (~8.5 MB), runs Gradle `assembleRelease bundleRelease` using the preserved release keystore outside Git, and verifies `apksigner verify` + `aapt2 dump badging`.
4. **Windows Direct Installer:** Runs Electron `45.8.2` NSIS packaging (`npm run build:win`) producing `BayanStudio-Setup.exe`.
5. **Microsoft Store MSIX:** Runs `scripts/build-msix.ps1 -Mode Store` reusing the unpacked Electron build, stripping `elevate.exe`, injecting `msix-store-package.json`, preserving verified Partner Center identity (`ShuvoRahmanShuv.BayanStudio` / `9MZNZZ27GZFW`), and packing an unsigned `.msix` ready for Microsoft Store signing.
6. **Manifest & Integrity Output:** Emits `SHA256SUMS.txt` and `RELEASE_MANIFEST.json` inside `releases/v<version>-candidate/` (or `releases/v<version>/` on promotion).

## 3. Automated CI/CD Validation Gate (`.github/workflows/release-validation.yml`)
Runs on every push/PR to `main` with least-privilege `contents: read` permissions:
- Verifies `node scripts/sync-version.mjs --check`
- Runs `frontend` TypeScript + Vite + 27-page SEO validator
- Runs `worker` TypeScript check
- Verifies Microsoft Partner Center Store identity integrity (`9MZNZZ27GZFW`, `ShuvoRahmanShuv.BayanStudio`).

## 4. Non-Disruptive Cross-Platform Update Detection
- **PWA (`sw.js` + `pwa.ts`):** Upgrades remain in `waiting` state instead of calling unconditional `skipWaiting()`. Studio displays a dismissible banner (`Save & Reload` / `Later`) so in-progress caption edits or exports are never interrupted.
- **Android APK (`updateChecker.ts`):** Checks `/version.json` (skipped in Strict Offline Mode), displays installed version (`v8.4.0 · Android (840)`), and offers a direct verified APK download link + SHA-256 without silent installation.
- **Windows Direct (`.exe`):** Displays `v8.4.0 · Windows x64` and offers verified `.exe` download + SHA-256.
- **Microsoft Store (`msix-store-package.json`):** Displays `v8.4.0 · Microsoft Store`, suppresses external unsigned `.exe` prompts (Store Policy 10.2.2), and routes update checks strictly to Microsoft Store (`9MZNZZ27GZFW`).

## 5. Primary Maintainer Release Responsibilities

The primary maintainer (`@ShuvoRahmanShuv`) executes dependency updates, version bumping (`version.json` + `sync-version.mjs`), build and artifact verification (`SHA256SUMS.txt` / `RELEASE_MANIFEST.json`), preview QA, cross-platform compatibility checks (Web, PWA, Windows Direct, Microsoft Store, Android), production Worker/Pages promotion, regression testing, CI/CD maintenance, documentation synchronization, and production issue response.
