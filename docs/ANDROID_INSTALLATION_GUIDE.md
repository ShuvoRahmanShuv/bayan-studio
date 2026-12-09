# Bayan Studio — Android Application Guide (`BayanStudio-Android.apk` & `.aab`)

Bayan Studio ships as a dedicated, signed Android application (`com.bayanstudio.app`, version `4.0.0`, `versionCode 400`) built with **Capacitor 7** over Bayan Studio's on-device AI engine — requiring **zero connection to your laptop**, **zero paid servers**, and **\$0 Google Play Console fees**.

---

## 1. Release Artifacts Built & Verified

| Artifact | Path | Measured Size | Signing Status | Distribution Purpose |
|---|---|---:|---|---|
| **Signed Release APK** | `dist-android/BayanStudio-Android.apk` | **`3.33 MB`** | Signed (`SHA384withRSA` 2048-bit PKCS12 keystore stored strictly outside Git at `%USERPROFILE%\.bayan-studio-signing\bayan-release.jks`; verified via Android SDK `apksigner verify`) | Free direct installation via GitHub Releases & website download |
| **Signed App Bundle** | `dist-android/BayanStudio-Android.aab` | **`3.15 MB`** | Signed with same out-of-repo release keystore | Ready for future Google Play publication if a developer account is ever funded |

---

## 2. Why Free Direct APK + PWA Instead of Google Play

Official Google Play Console documentation requires a **US\$25 one-time registration fee** (credit/debit card required, prepaid cards not accepted) plus **12 closed testers for 14 continuous days** for personal accounts before public release.

In strict adherence to Bayan Studio's **\$0 cost requirement**, Bayan Studio is **NOT** claimed to be on Google Play. Instead, Android users have two 100% free, legitimate installation methods:
1. **Installable Android PWA:** Visit the public Bayan Studio HTTPS URL in Android Chrome and tap **Install App** (zero sideloading warning, automatic updates).
2. **Direct Signed APK (`BayanStudio-Android.apk`):** Download directly from free **GitHub Releases** (supports Android 6.0 / API 23 through Android 15 / API 35+).

---

## 3. Installing `BayanStudio-Android.apk` on an Android Phone

1. Download **`BayanStudio-Android.apk`** (`3.33 MB`) from the latest Bayan Studio GitHub Release on your phone (and optionally verify its SHA-256 hash against `SHA256SUMS.txt`).
2. Tap the downloaded APK in your Android Files app or browser Downloads.
3. If Android prompts *"For your security, your phone currently isn't allowed to install unknown apps from this source"*, tap **Settings -> Allow from this source**, then tap **Install**.
4. Open **Bayan Studio** from your home screen — your Black & Gold app icon and splash screen launch directly into the standalone studio (`https://localhost` secure WebView context).

---

## 4. Device-Aware Performance on Android Phones

- **Automatic Hardware Detection:** Tested live on the **Pixel 7 Android Emulator** (`com.bayanstudio.app/.MainActivity`, `0` fatal crashes, `ON-DEVICE AI · WASM CPU + WebCodecs` detected automatically):
  - On **4 GB RAM phones** (e.g., Samsung Galaxy A24 / entry-level devices), Bayan Studio automatically selects **Lightweight Mode** (`Whisper Tiny ~42 MB` + `Opus-MT Arabic->English ~112 MB`, `< 1 GB` peak RAM) and shows an honest compatibility banner advising against loading `NLLB-200 600M` (`~2.9 GB` RAM) on 4 GB phones.
  - On **6–8+ GB RAM modern phones**, users can switch to **Balanced Mode** (`Whisper Small ~240 MB` + `Opus-MT Ar->En ~112 MB`) for substantially stronger Arabic accuracy.
- **Native Media & Sharing:**
  - Import videos directly from Android Gallery or Files (`READ_MEDIA_VIDEO` / `READ_MEDIA_AUDIO`).
  - Export burned-in H.264 + AAC `.mp4` videos on-device via **WebCodecs + Canvas** (`MediaRecorder` fallback on older WebViews) and share directly to WhatsApp, YouTube, Instagram, or Telegram using **Share Video**.
  - Works **100% offline** after AI models are cached on first run (`App Shell: Offline Ready (APK)` + `AI Models: Cached Offline`).

---

## 5. Rebuilding Signed APK & AAB From Source (Without Committing Keys)

Store your signing keystore outside the repository (e.g., `%USERPROFILE%\.bayan-studio-signing\bayan-release.jks`) and supply credentials strictly via environment variables:

```powershell
cd frontend
npm.cmd run build

cd ..\mobile
npx.cmd cap copy android

$env:JAVA_HOME = "$env:USERPROFILE\.jdks\temurin-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:BAYAN_KEYSTORE_PATH = "$env:USERPROFILE\.bayan-studio-signing\bayan-release.jks"
$env:BAYAN_KEYSTORE_PASS = "<your-local-keystore-password>"
$env:BAYAN_KEY_ALIAS = "bayan-release"
$env:BAYAN_KEY_PASS = $env:BAYAN_KEYSTORE_PASS

cd android
.\gradlew.bat assembleRelease bundleRelease --no-daemon
```
