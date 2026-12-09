# Bayan Studio — Free Release & Update Distribution Guide

Bayan Studio distributes all four platforms at **\$0 cost** using **Cloudflare Pages Free** (Web/PWA) and **GitHub Releases** (Windows Installer & Android APK/AAB).

---

## 1. Release Artifacts Matrix

| Platform | Artifact File | Host | Free Limit | Auto-Update / Upgrade Path |
|---|---|---|---|---|
| **Public Web & PWA** | `frontend/dist/` (`~812 KB`) | Cloudflare Pages Free (`*.pages.dev`) | Unlimited static bandwidth, 500 builds/mo | Automatic via Service Worker (`sw.js` stale-while-revalidate + versioned `SHELL_CACHE`) |
| **Windows Desktop** | `BayanStudio-Setup.exe` (`~87 MB`) | GitHub Releases (`v4.x.x`) | Up to `2 GiB`/file, unlimited bandwidth | Users download newer `BayanStudio-Setup.exe` (preserves user data/models) |
| **Android Direct Install** | `BayanStudio-Android.apk` (signed) | GitHub Releases (`v4.x.x`) | Up to `2 GiB`/file, unlimited bandwidth | Install newer signed APK with same release keystore (`versionCode` incremented) |
| **Android Store Bundle** | `BayanStudio-Android.aab` (signed) | GitHub Releases / local archive | Ready if Play Console is ever funded later | Not uploaded to Google Play while operating under \$0 rule |

---

## 2. Step-by-Step Release Checklist

1. **Bump versions consistently:**
   - `frontend/package.json` (`version`)
   - `frontend/public/sw.js` (`SHELL_CACHE` version suffix, e.g., `bayan-studio-shell-v4`)
   - `desktop/package.json` (`version`)
   - `mobile/android/app/build.gradle` (`versionCode` + `versionName`)
2. **Pre-release Security Audit (Mandatory):**
   - Confirm zero `.env`, `*.jks`, `*.keystore`, `models/`, or API keys are tracked by `git status`.
   - Keep `C:\Users\HP\.bayan-studio-signing\bayan-release.jks` backed up safely **outside** Git (losing the keystore prevents in-place APK upgrades!).
3. **Build all deliverables cleanly:**
   - Web/PWA: `cd frontend && npm.cmd run build`
   - Windows: `cd desktop && npm.cmd run build:win` -> `dist-desktop/BayanStudio-Setup.exe`
   - Android: `cd mobile && npx.cmd cap sync android` + Gradle `assembleRelease` & `bundleRelease` -> `dist-android/BayanStudio-Android.apk` & `dist-android/BayanStudio-Android.aab`
4. **Generate SHA-256 checksums (`SHA256SUMS.txt`):**
   ```powershell
   Get-FileHash dist-desktop\BayanStudio-Setup.exe, dist-android\BayanStudio-Android.apk, dist-android\BayanStudio-Android.aab -Algorithm SHA256 | Format-Table -AutoSize
   ```
5. **Deploy Web + Publish Free GitHub Release:**
   - Deploy `frontend/dist` to Cloudflare Pages (`wrangler pages deploy frontend/dist --project-name bayan-studio`).
   - Tag `v4.0.0`, push to `ShuvoRahmanShuv/bayan-studio`, and attach `BayanStudio-Setup.exe`, `BayanStudio-Android.apk`, `BayanStudio-Android.aab`, and `SHA256SUMS.txt` to the GitHub Release.
