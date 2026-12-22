# Bayan Studio v8.4.0 — Download & Multi-Platform Distribution Report

**Audit Date:** December 21, 2026  
**Candidate Release:** `v8.4.0` (Android `versionCode 840`, Microsoft Store MSIX `8.4.0.0`)  
**Current Live Public Release (Until Owner Approves V8.4):** `v8.3.0` (`https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.3.0`) + Microsoft Store `9MZNZZ27GZFW` (currently serving `8.2.0.0` live on Store)

---

## 1. Distribution Channel Matrix

| Platform | Distribution Channel | Official Public Artifact / URL | Packaging Integrity | Consumer Visibility |
|---|---|---|---|---|
| **Web + Studio + PWA** | Cloudflare Pages (`https://bayan-studio.pages.dev/`) | `/` + `/studio/` + `manifest.webmanifest` + `sw.js` | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, scoped COOP/COEP on `/studio*` | Primary instant web entry & installable PWA |
| **Android (Direct)** | GitHub Releases (direct HTTPS download) | `BayanStudio-Android.apk` | Signed v1 + v2 APK (`apksigner verify` PASS, `minSdk 23`, `targetSdk 35`) | Direct Download APK button in `#install` |
| **Android (Play Store)** | GitHub Releases / Google Play Console | `BayanStudio-Android.aab` | Signed Android App Bundle (`versionCode 840`) | Developer / Play Store artifact only (never advertised as consumer APK) |
| **Windows — Option 1 (Direct)** | GitHub Releases (direct HTTPS download) | `BayanStudio-Setup.exe` | NSIS x64 Electron installer (per-user & elevated paths, `sandbox: true`) | Option 1 — Direct Installer (`.exe`) in `#install` |
| **Windows — Option 2 (Store)** | Official Microsoft Store | `https://apps.microsoft.com/detail/9MZNZZ27GZFW` (`ms-windows-store://pdp/?productid=9MZNZZ27GZFW`) | Verified HTTP `200` live Store listing; unsigned `BayanStudio-v8.4.0.0-x64-Store.msix` built for Partner Center | Option 2 — Official Microsoft Store badge in `#install` |

---

## 2. Verified Live Public Assets (`v8.3.0` & Microsoft Store `9MZNZZ27GZFW`)

To avoid publishing dead links while V8.4 awaits final owner approval, `version.json` sets `latestBuildVersion: "8.4.0"` and `latestApprovedVersion: "8.3.0"`. Every public download link rendered in the `#install` Download Center on `https://v8-4-preview.bayan-studio.pages.dev/#install` points exclusively to verified HTTP `200` assets:

| Verified Live Asset | Verified URL | HTTP Status | Observed Size | Observed SHA-256 |
|---|---|---:|---:|---|
| **Android Direct APK (`v8.3.0`)** | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.3.0/BayanStudio-Android.apk` | `200 OK` | `8,829,610 B` (`8.4 MB`) | `9db2a743c5ed5ca84471b6ddc2380c67d740f93ef3148e0a119ff5cc568b5e4e` |
| **Windows Direct EXE (`v8.3.0`)** | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.3.0/BayanStudio-Setup.exe` | `200 OK` | `92,915,814 B` (`88.6 MB`) | `b8d4cf95a484ac2684a94f538f8759f9dbd830d525a4d637b8c44bb3c13cff64` |
| **Checksums (`v8.3.0`)** | `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v8.3.0/SHA256SUMS.txt` | `200 OK` | `274 B` | Verified via `Invoke-WebRequest` |
| **Microsoft Store Listing** | `https://apps.microsoft.com/detail/9MZNZZ27GZFW` | `200 OK` | HTML PDP | Live Identity `ShuvoRahmanShuv.BayanStudio` (`8.2.0.0` live on Store) |

---

## 3. Built & Verified V8.4.0 Release Candidate Artifacts (`releases/v8.4.0-candidate/`)

All 4 native V8.4.0 artifacts were built in a single run via `scripts/build-release-candidates.ps1` and verified before presentation:

| Artifact | Platform | Version / Code | Exact Size | SHA-256 | Verification Performed |
|---|---|---|---:|---|---|
| **`BayanStudio-Android.apk`** | Android Direct | `8.4.0` (`840`) | `8,846,088 B` (`8.44 MB`) | `a21907a7f4dc3589d0c68728e0fe8c7cdd45234f3ce17a884148aae30239de55` | `apksigner verify` PASS (v1+v2, 1 signer); `com.bayanstudio.app`, `minSdk 23`, `targetSdk 35` |
| **`BayanStudio-Android.aab`** | Google Play Bundle | `8.4.0` (`840`) | `8,614,165 B` (`8.22 MB`) | `029504439a2b1bf32af39b891fdc6def6be2d34fa718321cdd127c37b38b0253` | Gradle `signReleaseBundle` + `bundleRelease` exit `0`; signed with preserved release keystore |
| **`BayanStudio-Setup.exe`** | Windows x64 Direct | `8.4.0` (Electron `45.8.2`) | `122,968,048 B` (`117.27 MB`) | `ed974e1addb7582829942e2cef5e8a8d6730e66abd1147107e09c5e4ff2d5343` | Electron 45.8.2 NSIS x64 build exit `0`; isolated launch verified `crossOriginIsolated: true`, `sandbox`, `dnsRebind: 403`, `cleanExit: 0` |
| **`BayanStudio-v8.4.0.0-x64-Store.msix`** | Microsoft Store x64 | `8.4.0.0` (Electron `45.8.2`) | `165,276,600 B` (`157.62 MB`) | `c458889ebf8bfcf00075552105b552c572561a087047877b850901b0afbb2668` | Unpacked `AppxManifest.xml` verified Partner Center Identity `ShuvoRahmanShuv.BayanStudio`, Publisher `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5`, `45` assets, `elevate.exe` count `0`, unsigned for Store signing |

Metadata manifests written alongside artifacts:
- `releases/v8.4.0-candidate/RELEASE_MANIFEST.json`
- `releases/v8.4.0-candidate/SHA256SUMS.txt`

---

## 4. Promotion Procedure (Upon Explicit Owner Approval)

1. Update `version.json` `latestApprovedVersion` from `"8.3.0"` to `"8.4.0"`, update the verified `v8.4.0` file sizes and SHA-256 hashes, and run `node scripts/sync-version.mjs`.
2. Commit and push `main` + annotated tag `v8.4.0` to `ShuvoRahmanShuv/bayan-studio` via repo-local isolated `GH_CONFIG_DIR`.
3. Create GitHub Release `v8.4.0` attaching `BayanStudio-Android.apk`, `BayanStudio-Android.aab`, `BayanStudio-Setup.exe`, `SHA256SUMS.txt`, and `RELEASE_MANIFEST.json` (preserving all prior releases `v4.0.0`–`v8.3.0`).
4. Deploy `worker/` (`v8.4.0`) to Cloudflare Workers and rebuild/deploy `frontend/dist` to Cloudflare Pages `main` (`https://bayan-studio.pages.dev/`).
5. Verify every public `v8.4.0` download URL returns `HTTP 200` and matches `SHA256SUMS.txt`.
6. Owner uploads `releases/v8.4.0-candidate/BayanStudio-v8.4.0.0-x64-Store.msix` to Microsoft Partner Center for Store certification; update `microsoftStore.liveStoreVersion` in `version.json` only after Microsoft confirms publication.
