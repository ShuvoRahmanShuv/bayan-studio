# Bayan Studio — Microsoft Store (MSIX) Publishing & Release Runbook

This runbook documents the **$0-cost Microsoft Store packaging, validation, and release pipeline** for **Bayan Studio** (`v8.2.0`+), alongside the existing direct-download Windows NSIS installer (`BayanStudio-Setup.exe`).

---

## 1. Why MSIX Was Selected (`$0` Cost Architecture)

| Distribution Method | Code-Signing Cost | Microsoft Hosting & Updates | Selected? |
| --- | --- | --- | --- |
| **MSIX (Electron 35 + Windows SDK `MakePri` + `MakeAppx`)** | **$0** — Microsoft signs Store-distributed MSIX packages automatically after certification | Yes — Microsoft hosts `.msix` and delivers automatic Store updates; clean AppData/registry virtualization on uninstall | **Selected** |
| **Unpackaged Win32 `.exe` (NSIS installer)** | Paid — requires a commercial CA code-signing certificate chaining to the Microsoft Trusted Root Program (`~$200–$500/yr`) | No — requires external CDN hosting and silent installer switches | Preserved for GitHub Releases direct download only |
| **Hosted PWA wrapper (PWABuilder)** | `$0` | Depends on live website origin; lacks bundled Electron desktop workspace parity | Not selected |

**Preservation Guarantee:** The existing GitHub Releases direct-download installer (`cd desktop && npm run build:win` -> `dist-desktop/BayanStudio-Setup.exe`) and `scripts/build-release-candidates.ps1` remain **100% untouched**.

---

## 2. Store Packaging Architecture (`desktop/store/` & `scripts/`)

- **`desktop/store/AppxManifest.template.xml`**: Official Windows 10/11 Desktop Bridge MSIX manifest (`Windows.Desktop`, `MinVersion="10.0.19041.0"`, `MaxVersionTested="10.0.26100.0"`, `x64`, `EntryPoint="Windows.FullTrustApplication"`). Declares only minimal required capabilities:
  - `internetClient` (Cloud AI routing & optional account sync)
  - `rescap:runFullTrust` (Electron 35 desktop runtime + local COOP/COEP loopback server)
  - `DeviceCapability:microphone` (optional built-in local voice recorder)
- **`desktop/store/partner-center-identity.json`**: Single source of truth for Partner Center-assigned `IdentityName`, `Publisher`, and `PublisherDisplayName`. Guarded by `"verifiedFromPartnerCenter": false` so `build-msix.ps1 -Mode Store` **refuses to emit a Store package with placeholder/invented identity values**.
- **`desktop/store/assets/`** (45 PNGs): Crisp vector-rasterized visual assets (`StoreLogo`, `Square44x44Logo` scales + plated/unplated/lightunplated targetsizes `16/24/32/48/256`, `Square71x71Logo`, `Square150x150Logo`, `Square310x310Logo`, `Wide310x150Logo`) compiled into a single unified `resources.pri` by Windows SDK `makepri.exe`.
- **`desktop/store/listing-assets/`** & **`desktop/store/screenshots/`**: Store brand artwork + genuine `1920×1080` captures of the live Windows Bayan Studio desktop application.
- **Security & Policy Hygiene:**
  - `scripts/build-msix.ps1` explicitly strips `electron-builder`'s unused `resources\elevate.exe` UAC helper from the MSIX payload.
  - Injects `app\resources\msix-store-package.json` ONLY into the MSIX staging folder so `desktop/main.cjs` & `desktop/preload.cjs` automatically:
    - Skip probing localhost port 8000 for external Python dev sidecars on startup (faster launch, zero external process spawning).
    - Hide external unsigned `.exe` installer download links inside the Microsoft Store build (Policy 10.2.2 hygiene).
    - Expose **Privacy & Data Handling** (`https://bayan-studio.pages.dev/privacy/`) and **Support & Contact** (`https://bayan-studio.pages.dev/contact/`) in the Help menu.

---

## 3. Prerequisites on Windows Build Machine

1. **Node.js 22+** (verified on Node 24)
2. **Windows 10/11 SDK** (provides `makepri.exe`, `makeappx.exe`, `signtool.exe` — auto-detected under `C:\Program Files (x86)\Windows Kits\10\bin\<version>\x64`)
3. **Windows App Certification Kit (WACK)** (`C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe`, included with the Windows SDK)
4. **Microsoft Edge or Chrome** (only when regenerating Store PNG assets via `node scripts/generate-store-assets.cjs`)

---

## 4. Step-by-Step: Local QA & Windows App Certification Kit (WACK)

### A. Build the LocalTest MSIX (standard PowerShell, no admin needed)

```powershell
# Optional: regenerate PNG icons if SVG brand artwork changed
node scripts/generate-store-assets.cjs

# Build frontend + unpacked Electron + LocalTest MSIX (signed with ephemeral local cert outside Git)
.\scripts\build-msix.ps1 -Mode LocalTest -RebuildFrontend
```

Output:
- `dist-desktop\BayanStudio-v8.2.0.0-x64-LocalTest.msix` (gitignored)
- Ephemeral local-only public cert exported to `%LOCALAPPDATA%\BayanStudio-MSIX-LocalTest\BayanStudio-LocalTest.cer` (strictly outside Git)

### B. Run Sideload Install, Launch, WACK & Clean Uninstall Test (Administrator PowerShell)

Trusting a local self-signed test certificate and running Microsoft's `appcert.exe` require Windows Administrator elevation:

```powershell
# Right-click Windows Terminal / PowerShell -> "Run as administrator", then cd to repo root:
.\scripts\test-msix-local.ps1
```

This script automatically:
1. Trusts the local test cert in `LocalMachine\TrustedPeople`.
2. Installs `BayanStudio-v8.2.0.0-x64-LocalTest.msix` via `Add-AppxPackage`.
3. Launches the installed MSIX via `shell:AppsFolder\<PFN>!BayanStudio` and confirms it stays running cleanly.
4. Runs Microsoft's **Windows App Certification Kit (`appcert.exe`)** and saves the XML report to `dist-desktop\wack-localtest-report.xml`.
5. Cleanly uninstalls `BayanStudio.LocalTest` via `Remove-AppxPackage`.
6. Removes the temporary test certificate from `LocalMachine\TrustedPeople`.

---

## 5. Step-by-Step: Free `$0` Microsoft Partner Center Registration & Submission

### Step 1 — Register Free Individual Developer Account (Owner Action)
1. Go to **`https://storedeveloper.microsoft.com/`** using your personal Microsoft account.
2. Choose **Individual developer (Free — $0)**.
3. Complete Microsoft's **government-ID + mobile selfie verification**, MFA, and App Developer Agreement.
4. Wait for verification approval and access to Partner Center (`https://partner.microsoft.com/dashboard`).

### Step 2 — Reserve `Bayan Studio` & Copy Assigned Product Identity (Owner Action)
1. In Partner Center -> **Apps and games** -> **New product** -> **MSIX or PWA app**.
2. Check availability and reserve the name **`Bayan Studio`**.
3. Open **Product management** -> **Product Identity** and copy the **exact** three Microsoft-assigned values:
   - `Package/Identity/Name` (e.g., `12345YourPublisher.BayanStudio`)
   - `Package/Identity/Publisher` (e.g., `CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX`)
   - `Package/Properties/PublisherDisplayName` (your verified Partner Center publisher display name)

### Step 3 — Update `desktop/store/partner-center-identity.json` & Build Store MSIX
1. Replace the placeholder values in `desktop/store/partner-center-identity.json` with your exact Partner Center values and set `"verifiedFromPartnerCenter": true`.
2. Build the production Store upload package (intentionally **unsigned** so Microsoft signs it upon certification):

```powershell
.\scripts\build-msix.ps1 -Mode Store -RebuildFrontend
```

Output:
- `dist-desktop\BayanStudio-v8.2.0.0-x64-Store.msix` (unsigned, ready for direct Partner Center upload)

### Step 4 — Complete Submission in Partner Center
Use the copy-paste kit in **`desktop/store/STORE_LISTING_COPY.md`**:
1. **Pricing and availability:** Free (`$0`), all markets.
2. **Properties:** Category `Photo + video`, Privacy Policy URL `https://bayan-studio.pages.dev/privacy/`, Website `https://bayan-studio.pages.dev/`, Support `https://bayan-studio.pages.dev/contact/`.
3. **Age ratings:** Complete IARC questionnaire (All Other App Types -> Everyone / PEGI 3+ / IARC 3+) and personally check the IARC Terms of Use / age-of-majority attestation.
4. **Packages:** Upload `dist-desktop\BayanStudio-v8.2.0.0-x64-Store.msix` (Partner Center validates manifest identity and queues Microsoft Store signing).
5. **Store listings (English (United States)):** Paste title, short/full descriptions, features, search terms, and upload brand artwork (`desktop/store/listing-assets/`) + genuine Windows app screenshots (`desktop/store/screenshots/`).
6. **Submission options:**
   - Enable **Publish this submission as soon as it passes certification**.
   - Fill **Restricted capabilities (`runFullTrust`)** justification (Partner Center surfaces this field once the MSIX package is validated).
   - Paste **Notes for certification** under **Additional Testing Information** explaining Guest Mode testing, `runFullTrust`, and optional `microphone` usage.
7. Click **Submit for certification** and monitor certification in Partner Center.

---

## 6. Verified Production Store Record (`v8.2.0.0`)

- **App Name:** `Bayan Studio`
- **Microsoft Store Product ID:** `9MZNZZ27GZFW`
- **Public Store URL (live upon certification & publication):** `https://apps.microsoft.com/detail/9MZNZZ27GZFW`
- **Windows Store Protocol URI:** `ms-windows-store://pdp/?productid=9MZNZZ27GZFW`
- **Package Identity Name:** `ShuvoRahmanShuv.BayanStudio`
- **Package Publisher:** `CN=B56CCAA0-88DD-452A-A0AF-E1D78ABDA2A5`
- **Publisher Display Name:** `Shuvo Rahman Shuv`
- **Package Family Name (PFN):** `ShuvoRahmanShuv.BayanStudio_ftmqw0g3hzhtc`
- **Initial Submission:** `Submission 1` (ID `1152921505702744132`, submitted `2026-12-17`)
- **Uploaded Package:** `BayanStudio-v8.2.0.0-x64-Store.msix` (`120.96 MB`, unsigned for Store signing, `v8.2.0.0`, `x64`, SHA-256 `00de54f2b74bfa7158ac3351390f8081986941e2d4f65fc951c5c84bd56df6d5`)
- **Local WACK Verification (`appcert.exe`):** `OVERALL RESULT: PASS` (all 45 MSIX assets enforced `< 204,800` bytes; sideload install, AUMID launch, and clean uninstall verified).

---

## 7. Future Release Workflow (Version Updates)

For every new release (e.g., `8.3.0`):
1. Bump version across `frontend/package.json`, `desktop/package.json`, `mobile/android/app/build.gradle`, and `desktop/main.cjs` (`8.3.0` -> MSIX 4-part version auto-derives `8.3.0.0`).
2. Run direct-download cross-platform release build as usual (`.\scripts\build-release-candidates.ps1 ...`) — preserves NSIS `.exe` on GitHub Releases.
3. Run Store MSIX build: `.\scripts\build-msix.ps1 -Mode Store -RebuildFrontend`.
4. Optionally validate locally with `.\scripts\build-msix.ps1 -Mode LocalTest` + elevated `.\scripts\test-msix-local.ps1`.
5. Upload the new `BayanStudio-v8.3.0.0-x64-Store.msix` in a new Partner Center submission and update "What's new in this version".
