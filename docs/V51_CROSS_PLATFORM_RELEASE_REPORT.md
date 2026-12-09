# Bayan Studio v5.1.0 — Cross-Platform Release & Verification Report

**Release Tag:** `v5.1.0` (preserving `v4.0.0` intact on GitHub Releases)  
**Repository:** `https://github.com/ShuvoRahmanShuv/bayan-studio`  
**Live Public Website:** `https://bayan-studio.pages.dev/`  
**Release Date:** December 9, 2026  
**Recurring Infrastructure Cost:** `$0.00 / month` (Cloudflare Pages Free + GitHub Releases Free + 100% On-Device AI)

---

## 1. Cross-Platform Distribution Summary

| Platform | Artifact / Destination | Version | Size | Verification Status |
|---|---|---|---|---|
| **Public Website** | `https://bayan-studio.pages.dev/` (`/` + `/studio/`) | `5.1.0` | `/` JS `22.04 kB` (`8.30 kB` gzip); 6 media clips `1.78 MB` WebM total | **LIVE VERIFIED** — `HTTP 200 OK`, `COOP`/`COEP` active, `0` console errors, `0` localhost calls, `0px` overflow across 6 viewports (`1920`–`360`) |
| **Installable PWA** | `manifest.webmanifest` + `sw.js` (`bayan-studio-shell-v5.1`) | `5.1.0` | Precaches new v5.1 icons + `/` & `/studio/` shell (excludes `/media/*`) | **LIVE VERIFIED** — `HTTP 200 OK`, Network-First HTML navigation + offline route fallback |
| **Windows Desktop** | `BayanStudio-Setup.exe` (NSIS x64, Electron 35.7.5) | `5.1.0` | `88.43 MB` (`92,723,358` bytes) | **BUILT & HASHED** — New multi-res `icon.ico`, branded loading splash window, Help → About v5.1.0 dialog, marketing `/media/` excluded |
| **Android APK (Signed)** | `BayanStudio-Android.apk` (`com.bayanstudio.app`) | `5.1.0` (`versionCode 510`) | `6.01 MB` (`6,306,561` bytes) | **SIGNED & EMULATOR VERIFIED** — `apksigner verify` `v1 + v2` valid; installed & launched on `Pixel_7` (`APP_PID=9595`, new adaptive icon visually verified), marketing `/media/` excluded |
| **Android App Bundle** | `BayanStudio-Android.aab` (Signed) | `5.1.0` (`versionCode 510`) | `5.82 MB` (`6,100,981` bytes) | **SIGNED & BUILT** — Ready for future Play Console distribution without paying fees today |

---

## 2. Release Integrity Checksums (`SHA256SUMS.txt`)

```text
bf3c96693ec0a2d18d591d51c1b5db1f49889f76ee7b5fe6520ec9fb8fec9c6d  BayanStudio-Setup.exe
18c7476ea534a58226c42712f6de5e7691236064bcab53b362fdd06984be240f  BayanStudio-Android.apk
ac4912524f230e160701401c4471404a4474143237cbcd116ee451ad98e068b0  BayanStudio-Android.aab
```

---

## 3. Public Download URLs (`v5.1.0`)

- Release Page: `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v5.1.0`
- Windows Installer: `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v5.1.0/BayanStudio-Setup.exe`
- Android APK: `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v5.1.0/BayanStudio-Android.apk`
- Android AAB: `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v5.1.0/BayanStudio-Android.aab`
- Checksums: `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v5.1.0/SHA256SUMS.txt`

---

## 4. Security & Account Isolation Audit

- Zero API keys, tokens, `.env` files, `.wrangler/` caches, or Android signing keystores committed to Git (`SECRET_HITS=0`).
- Android signing keystore remains strictly outside the repository (configured via environment variables at build time, never committed).
- Repository-local Git identity (`ShuvoRahmanShuv`) and isolated portable GitHub CLI auth were used; global Git configuration and sibling SSH keys were never modified.
- Prior GitHub Release `v4.0.0` remains preserved intact.
