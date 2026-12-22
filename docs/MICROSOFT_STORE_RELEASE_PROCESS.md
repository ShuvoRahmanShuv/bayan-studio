# Bayan Studio — Microsoft Store Release & Update Process (V8.4)

## 1. Preserved Production Identity (DO NOT ALTER)
Verified from Microsoft Partner Center (`desktop/store/partner-center-identity.json`) and live public Microsoft Store page (`HTTP 200`):

- **Product Name:** `Bayan Studio`
- **Microsoft Store Product ID:** `9MZNZZ27GZFW`
- **Public Store Listing URL:** `https://apps.microsoft.com/detail/9MZNZZ27GZFW`
- **Windows Store Protocol URI:** `ms-windows-store://pdp/?productid=9MZNZZ27GZFW`
- **Package Identity Name:** `ShuvoRahmanShuv.BayanStudio`
- **Package Publisher:** `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5`
- **Publisher Display Name:** `Shuvo Rahman Shuv`
- **Package Family Name (PFN):** `ShuvoRahmanShuv.BayanStudio_ftmqw0g3hzhtc`
- **Current Live Store Version:** `8.2.0.0` (verified live on Microsoft Store; V8.4.0.0 is NOT claimed live until Microsoft certifies and publishes the new submission)

## 2. How V8.4.0.0 MSIX Is Built
Built automatically by `scripts/build-release-candidates.ps1` (or directly via `.\scripts\build-msix.ps1 -Mode Store -RebuildFrontend`):
1. Derives 4-part MSIX version (`8.4.0.0`) from root `version.json` / `desktop/package.json`.
2. Compiles unified `resources.pri` from 45 Store visual assets (every image strictly `< 204,800` bytes per WACK limits).
3. Strips `electron-builder`'s unused `elevate.exe` UAC binary (verified `0` occurrences inside the MSIX archive).
4. Injects `app/resources/msix-store-package.json` so `desktop/main.cjs` and `desktop/preload.cjs` enforce Microsoft Store Policy 10.2.2 (no external unsigned `.exe` installer links inside Store builds, no external localhost dev sidecar probing).
5. Packs unsigned `BayanStudio-v8.4.0.0-x64-Store.msix` using Windows SDK `makeappx.exe` (Microsoft Partner Center signs the Store MSIX upon certification at `$0` cost).

## 3. Authorized Partner Center Submission Workflow (After Owner Approval)
Never create a duplicate Microsoft Store listing. Update the existing `Bayan Studio` (`9MZNZZ27GZFW`) product:
1. Sign in to Microsoft Partner Center → **Apps and games** → **Bayan Studio (`9MZNZZ27GZFW`)**.
2. Click **Update** to start a new submission (preserving existing identity, Store ID, age rating, and listing).
3. Under **Packages**, upload `releases/v8.4.0/BayanStudio-v8.4.0.0-x64-Store.msix` (remove older `8.2.0.0` package once `8.4.0.0` validates).
4. Under **Store listings → English (United States) → What's new in this version**, paste the V8.4 release summary (complete translation enforcement, automatic failover, export reliability, daily quotas, security hardening).
5. Verify **Restricted capabilities (`runFullTrust`)** justification remains filled and click **Submit to the Store**.
6. Wait for Microsoft Store certification and public publication before updating `microsoftStore.liveStoreVersion` in `version.json` to `8.4.0.0`.

---

## 4. V8.4.0.0 Submission Verification Record (Submitted 2026-12-22 — In Certification)

| Check Item | Required Value / Rule | Verified Final Submission Result | Status |
|---|---|---|---|
| **Final Package Path** | `releases/v8.4.0/BayanStudio-v8.4.0.0-x64-Store.msix` | Present (`165,277,701 B`, `157.62 MB`, Electron `45.8.2`, Studio scroll fix) | **PASS** |
| **SHA-256 Digest** | Matches `SHA256SUMS.txt` & `RELEASE_MANIFEST.json` | `b6770074a5ca141318f69ef79f375dd6af013abf348e4b268f05dc90d84a197` | **PASS** |
| **Identity Name** | `ShuvoRahmanShuv.BayanStudio` | `ShuvoRahmanShuv.BayanStudio` | **PASS** |
| **Publisher** | `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5` | `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5` | **PASS** |
| **Publisher Display Name** | `Shuvo Rahman Shuv` | `Shuvo Rahman Shuv` | **PASS** |
| **Package Version** | `8.4.0.0` (strictly greater than live Store `8.2.0.0`) | `8.4.0.0` (`ProcessorArchitecture="x64"`, `8.2.0.0` removed from Submission 2) | **PASS** |
| **TargetDeviceFamily** | `Windows.Desktop` (`10.0.19041.0` – `10.0.26100.0`) | `MinVersion="10.0.19041.0"`, `MaxVersionTested="10.0.26100.0"` | **PASS** |
| **Capabilities** | Minimal required set | `internetClient`, `rescap:runFullTrust`, `microphone` | **PASS** |
| **Visual Assets** | Complete Store icon & tile matrix | `45` PNG assets (`StoreLogo`, `Square44/71/150/310`, `Wide310`) | **PASS** |
| **Package Signature** | Unsigned for Partner Center Store signing (`HasAppxSignature=False`) | `HasAppxSignature: False` | **PASS** |
| **WACK UAC Hygiene** | `0` `elevate.exe` binaries | `ElevateExeCount: 0` | **PASS** |
| **Policy 10.2.2 Marker** | `app/resources/msix-store-package.json` bundled | `HasStoreMarkerJson: True` (suppresses external `.exe` update links) | **PASS** |
| **Partner Center Submission** | Update existing product `9MZNZZ27GZFW` | **Submission 2 (`1152921505702798393`) submitted `2026-12-22`** — **Pre-processing / In certification** (public Store remains on `8.2.0.0` until Microsoft certifies and publishes `8.4.0.0`) | **SUBMITTED (IN CERTIFICATION)** |
