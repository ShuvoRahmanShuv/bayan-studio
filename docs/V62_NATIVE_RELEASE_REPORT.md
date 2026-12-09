# Bayan Studio v6.2.0 — Native Windows & Android Release Report

**Release Date:** 2026-12-09  
**Release Tag:** `v6.2.0` (`https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v6.2.0`)  
**Previous Releases Preserved:** `v4.0.0`, `v5.1.0`, `v5.2.0`, `v6.0.0` on GitHub Releases and `releases/v5.2.0/`, `releases/v6.0.0/`, `releases/v6.1.0/` locally — zero older artifacts modified or deleted.

---

## 1. Included V6.1 + V6.2 Improvements Over `v6.0.0`

1. **Multi-Provider Live Cloud AI Router (Zero Cost):** Groq (`whisper-large-v3-turbo` / `whisper-large-v3` / `openai/gpt-oss-120b` / `qwen/qwen3.8-27b`) live primary + Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo` + `@cf/meta/llama-4-scout-17b-16e-instruct`) automatic Zero-Data-Retention failover + opt-in Google Gemini 3.5 Transcribe / Flash-Lite + opt-in OpenRouter `:free` text-only translation + Azure Speech F0 hardened adapter (standby).
2. **Optional Session-Only Personal API Keys (BYOK):** Collapsed Settings card (`window.sessionStorage` only; zero server persistence/logging; never required for normal use).
3. **Privacy Wording Reconciliation:** Fixed Studio dropzone hint, Settings privacy card, footer toggle (`CLOUD AI · ZDR`), homepage copy, and manifest so local video + local MP4 export are cleanly distinguished from compact extracted audio chunks sent to Zero-Data-Retention Cloud AI.
4. **Native Android Reliability Fixes (`BayanMediaPlugin.java`):**
   - Fixed cellular retry bug where temporary extracted audio chunks were deleted before `5xx` retries (now deleted only on `2xx` success; `cleanupTempFiles()` sweeps leftovers in `finally`).
   - Added whitelisted `X-Bayan-*` header forwarding on native HTTPS chunk uploads for full v6.2 parity.
   - Marketing `media/` videos stripped from APK assets after `npx cap sync android` so the APK stays lean (`8.22 MB`).

---

## 2. Verified `v6.2.0` Release Artifacts & Checksums

| Artifact | Size | Version / Signing Verification | SHA-256 Checksum | Public Download URL |
|---|---:|---|---|---|
| **`BayanStudio-Setup.exe`** | `92,732,489` bytes (`88.44 MB`) | Electron `35.7.5` x64 NSIS (`ProductVersion=6.2.0`), ASAR verified (`About Bayan Studio v6.2.0`, `byok-settings-card`, `Local video vs. cloud audio`), smoke-tested live (`111.3 MB` RAM, clean exit) | `7191259463acaa4eac2195cb3f4b045a07b9f854cff6b176ca48e29adc313ae1` | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v6.2.0/BayanStudio-Setup.exe` |
| **`BayanStudio-Android.apk`** | `8,614,668` bytes (`8.22 MB`) | `com.bayanstudio.app`, `versionCode 620`, `versionName 6.2.0`, `targetSdkVersion 35`, `apksigner verify` exit `0`, preserved signer cert SHA-256 `635f249d286e13c9bd8df3362eb677309a11632a50f2560f28aa19923378ce0c` (identical to `v6.0.0`) | `e0653a381ec30e670ee584ccb31591f531cd23a9907c11f70321df3c1f8ec152` | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v6.2.0/BayanStudio-Android.apk` |
| **`BayanStudio-Android.aab`** | `8,382,070` bytes (`7.99 MB`) | Play Store signed bundle using identical preserved `bayan-release.jks` keystore | `39c6869b28383a3d4c0a0a9432d88afdb2fd291d785d825d4197d3aa897f9e68` | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v6.2.0/BayanStudio-Android.aab` |
| **`SHA256SUMS.txt`** | `268` bytes | Checksum manifest for all three binaries | — | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v6.2.0/SHA256SUMS.txt` |

---

## 3. Smoke Test & Build Exit Codes

- **Frontend Production Build & Cloudflare Pages Deploy (`v6.2.0` links):** `npm run build` + `wrangler pages deploy` -> **exit `0`** (`https://d43705f7.bayan-studio.pages.dev` -> `https://bayan-studio.pages.dev`).
- **Windows Desktop Installer Build & Live Launch Smoke Test:** `npm run build:win` -> **exit `0`**; launched `dist-desktop/win-unpacked/Bayan Studio.exe` (`6.2.0.0`), confirmed live process for `5 s` (`111.3 MB` working set, zero crash, ASAR verified), cleanly terminated.
- **Android Signed APK & AAB Build (`Temurin JDK 21`):** `npx cap sync android` + `.\gradlew.bat assembleRelease bundleRelease --no-daemon` -> **exit `0`**; `apksigner verify --print-certs` -> **exit `0`**; `aapt2 dump badging` -> confirmed `versionCode='620' versionName='6.2.0'`.
- **Keystore Credential Hygiene:** Keystore file preserved outside the repository; password loaded transiently in memory during Gradle execution, wiped in `finally`, and verified absent from all source, docs, and logs (`SECRET_SCAN=CLEAN`).
