# Bayan Studio v6.1 — Physical Samsung Galaxy A24 (4 GB RAM) Acceptance Test Guide

**Prepared:** 2026-12-09  
**Target Device:** Samsung Galaxy A24 (4 GB RAM, Android / One UI)  
**Physical Acceptance Status:** **PENDING PHYSICAL DEVICE RUN** (`adb devices -l` returned `0` attached devices during preparation; physical-device acceptance is **not** claimed until executed on your Galaxy A24).

---

## 1. Ready-to-Test v6.1.0 Artifacts (Previous v5.2.0 & v6.0.0 Releases Preserved)

| Artifact | Path (Relative to Project Root) | Purpose |
|---|---|---|
| **Signed v6.1.0 Android APK** | `releases/v6.1.0/BayanStudio-Android.apk` | Signed with the preserved `bayan-release.jks` keystore (`versionCode 610`, `versionName 6.1.0`). Includes privacy-copy fixes, native chunk-retry fix, and v6.1 BYOK/consent parity. |
| **Signed v6.1.0 Android AAB** | `releases/v6.1.0/BayanStudio-Android.aab` | Play Store bundle signed with identical release key. |
| **30-Second Arabic 720p Test Video** | `releases/v6.1.0/test-videos/bayan_test_30s_arabic_720p.mp4` | Exact `30.0 s`, `1280×720`, H.264 (`yuv420p`) + AAC `44.1 kHz` (`0.67 MB`). Real spoken Arabic MSA + Gulf + Egyptian speech (`1` audio chunk). |
| **3-Minute Arabic 720p Stress Video** | `releases/v6.1.0/test-videos/bayan_test_3min_arabic_720p.mp4` | Exact `180.0 s`, `1280×720`, H.264 (`yuv420p`) + AAC `44.1 kHz` (`3.76 MB`). Real spoken Arabic across `3 × 60 s` chunks. |
| **v6.1.0 Windows Installer** | `releases/v6.1.0/BayanStudio-Setup.exe` | Electron `35.7.5` x64 NSIS setup (`88.44 MB`), smoke-tested locally. |

---

## 2. Install APK & Transfer Test Videos to Galaxy A24

### Option A — Via USB Debugging (Recommended — Enables Real RAM & Logcat Capture)
1. On your Samsung Galaxy A24: **Settings → Developer options → USB debugging** (ON), then connect USB cable and tap **Allow USB debugging**.
2. In **Windows PowerShell** (inside `projects\captions-ai-translator`):

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices -l

# Install v6.1.0 over existing v6.0.0 (same release signing key preserves app data)
& $adb install -r "releases\v6.1.0\BayanStudio-Android.apk"

# Push verified 30-second and 3-minute Arabic test MP4s into Galaxy A24 Movies/
& $adb push "releases\v6.1.0\test-videos\bayan_test_30s_arabic_720p.mp4" "/sdcard/Movies/bayan_test_30s_arabic_720p.mp4"
& $adb push "releases\v6.1.0\test-videos\bayan_test_3min_arabic_720p.mp4" "/sdcard/Movies/bayan_test_3min_arabic_720p.mp4"

# Trigger Android MediaStore scan so both clips appear immediately in Photo Picker / Gallery
& $adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Movies/bayan_test_30s_arabic_720p.mp4"
& $adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Movies/bayan_test_3min_arabic_720p.mp4"
```

### Option B — No-ADB Direct Transfer
Copy `releases\v6.1.0\BayanStudio-Android.apk`, `bayan_test_30s_arabic_720p.mp4`, and `bayan_test_3min_arabic_720p.mp4` to your Galaxy A24 via USB File Transfer (MTP) or Quick Share, tap `BayanStudio-Android.apk` in **My Files** to update/install.

---

## 3. Physical Acceptance Test Procedure (30-Second First, Then 3-Minute)

Run **Test Run 1 (`bayan_test_30s_arabic_720p.mp4`)** completely before running **Test Run 2 (`bayan_test_3min_arabic_720p.mp4`)**.

1. **Launch & Privacy Check:**
   - Open **Bayan Studio**. Confirm it opens directly into `/studio/index.html` with `CLOUD·HW` badge and `Cloud AI + Native Android Media3 (4 GB RAM)` pill.
   - Verify **zero** contradictory `"processed 100% locally"` wording: the dropzone hint and Settings privacy box must clearly state that **original videos and MP4 rendering stay local on-device**, while **compact extracted audio chunks (`<=60 s`) go to Cloudflare Workers AI (Zero Data Retention)** with consent.
   - Tick **Cloud AI Audio Consent**.
2. **Video Import:**
   - Tap the dropzone → select `bayan_test_30s_arabic_720p.mp4` in Android Photo Picker.
   - Confirm video filename, `1280×720`, `00:30` duration, and smooth preview appear immediately without freezing.
3. **Native Audio Extraction + Cloudflare AI Transcription + English Translation:**
   - Set **Spoken Language** to `Arabic (MSA)` (or `Auto-detect`) and **Translate Subtitles Into** to `English`.
   - Start a stopwatch and tap **Generate Captions & Open Editor**.
   - Record:
     - Time spent in `"Extracting audio natively on Android"` (expect `< 1 s` for 30 s, `< 2 s` for 3 min).
     - Total time until synchronized Arabic original + English translated captions appear.
   - Confirm captions display proper Arabic RTL script and natural English translation.
4. **Caption Editing:**
   - Tap any caption cue, edit one English word, save it, tap **Undo** then **Redo**, and switch **Caption Style Preset** (e.g., `Bilingual` or `Karaoke Highlight`).
   - Scrub the video preview and confirm the live subtitle overlay tracks playback smoothly.
5. **Native AndroidX Media3 Hardware MP4 Export:**
   - Open the **Export** tab. Confirm encoder shows `Native Android Media3 Hardware (...)` and resolution defaults to `720p` on 4 GB RAM.
   - Start a stopwatch and tap **Export Subtitled MP4**.
   - Record total Media3 render time until `100%`.
   - Tap **Share / Open** (native Android Share Sheet) and play the exported `.mp4` in Samsung Video Player / Gallery to verify burned-in English/Arabic subtitles are crisp, synced, and have clean audio.
6. **Repeat Steps 2–5 with `bayan_test_3min_arabic_720p.mp4` (`180 s`, 3 chunks):**
   - Confirm `3/3` audio chunks extract and upload cleanly without OOM or WebView reload.
   - Confirm Media3 hardware export finishes cleanly to `100%` without crashing or dropping out of RAM.

---

## 4. Real Memory & Crash Telemetry Commands (While Running on USB)

Run these in a separate PowerShell window during the **3-minute extraction**, **Cloud AI upload**, and **Media3 export** stages:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"

# 1. Capture live PSS / Native / Java Heap memory snapshot (MB)
& $adb shell dumpsys meminfo com.bayanstudio.app | Select-String "TOTAL PSS|Native Heap|Dalvik Heap|Graphics|GL mtrack"

# 2. Stream filtered logcat for BayanMedia, Media3 Transformer, WebView crashes, or LMK/OOM kills
& $adb logcat -c
& $adb logcat -v time | Select-String "BayanMedia|Transformer|MediaCodec|chromium|OutOfMemory|lowmemorykiller|com.bayanstudio.app"
```

### Galaxy A24 Measurement Record Template

| Metric | 30-Second Video (`bayan_test_30s_arabic_720p.mp4`) | 3-Minute Video (`bayan_test_3min_arabic_720p.mp4`) | Pass Criteria |
|---|---|---|---|
| Video Import & Preview | _record_ | _record_ | Instant, zero freeze |
| Native Audio Extraction Time | _record (s)_ | _record (s)_ | `< 3 s` (`MediaExtractor` AAC remux) |
| Cloud AI Transcribe + Translate Time | _record (s)_ | _record (s)_ | Clean Arabic + English cues |
| Caption Edit + Undo/Redo + Style Preview | _PASS / FAIL_ | _PASS / FAIL_ | Live overlay updates smoothly |
| Native Media3 Hardware Export Time | _record (s)_ | _record (s)_ | Completes `100%`, playable MP4 |
| Peak Total PSS RAM (`dumpsys meminfo`) | _record (MB)_ | _record (MB)_ | Stable on 4 GB RAM, zero OOM / crash |
| Logcat Fatal / OOM / LMK Errors | _record_ | _record_ | `0` fatal crashes or OOM kills |

---

## 5. Already-Verified Server & Desktop Controls (2026-12-09)

- **Quota Exhaustion & Zero Paid Fallback:** Deterministically verified against the bundled Worker `v6.1.0` (`4/4` assertions passed): Cloudflare `9,200/9,200` Neurons, all-5-provider free exhaustion with `consent=false`, session `40/40` chunk cap, and `> 660 s` duration cap all hard-stop with `HTTP 429`/`400`, `resets_at_utc`, and **`0` `AI.run` / `0` outbound `fetch` calls**.
- **Privacy Copy Audit:** Verified live on `https://bayan-studio.pages.dev/` and `/studio/` (`0` stale `"processed 100% locally"` or `"v5.2"` contradictions).
- **Windows v6.1.0 Desktop Installer:** `releases/v6.1.0/BayanStudio-Setup.exe` (`88.44 MB`) built cleanly; unpacked `Bayan Studio.exe` (`6.1.0.0`) smoke-tested cleanly (`114.2 MB` working set, verified ASAR v6.1 bundle, zero crash).
