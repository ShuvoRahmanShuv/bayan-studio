# Bayan Studio v6.2 — Physical Samsung Galaxy A24 (4 GB RAM) Acceptance Test Guide

**Prepared:** 2026-12-09  
**Target Device:** Samsung Galaxy A24 (4 GB RAM, Android / One UI)  
**Physical Acceptance Status:** **PENDING PHYSICAL DEVICE RUN** (`adb devices -l` returned `0` connected devices during finalization; emulator tests are not treated as physical-device acceptance).

---

## 1. Download / Install Latest Signed `v6.2.0` Android APK

- **Direct Public Download (GitHub Release `v6.2.0`):**  
  `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/download/v6.2.0/BayanStudio-Android.apk`
- **Local Repository Path:** `releases/v6.2.0/BayanStudio-Android.apk` (`versionCode 620`, `versionName 6.2.0`, signed with the exact preserved `bayan-release.jks` certificate so it upgrades seamlessly over `v6.0.0` / `v6.1.0`).
- **Pre-Built Verified Arabic Test Videos (720p H.264 + AAC):**
  - 30-second test clip (`0.67 MB`, `1` chunk): `releases/v6.1.0/test-videos/bayan_test_30s_arabic_720p.mp4`
  - 3-minute stress test (`3.76 MB`, `3 × 60 s` chunks): `releases/v6.1.0/test-videos/bayan_test_3min_arabic_720p.mp4`

### Fast USB Install & Video Push (Optional — Enables Real RAM & Logcat Profiling)
Enable **Settings → Developer options → USB debugging** on your Galaxy A24, connect USB, tap **Allow**, and run in **Windows PowerShell** from the project root:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices -l
& $adb install -r "releases\v6.2.0\BayanStudio-Android.apk"
& $adb push "releases\v6.1.0\test-videos\bayan_test_30s_arabic_720p.mp4" "/sdcard/Movies/bayan_test_30s_arabic_720p.mp4"
& $adb push "releases\v6.1.0\test-videos\bayan_test_3min_arabic_720p.mp4" "/sdcard/Movies/bayan_test_3min_arabic_720p.mp4"
& $adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Movies/bayan_test_30s_arabic_720p.mp4"
& $adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Movies/bayan_test_3min_arabic_720p.mp4"
```

*(Without USB: download `BayanStudio-Android.apk` directly on your Galaxy A24 from the GitHub Release link above and install via My Files / Chrome.)*

---

## 2. End-to-End Physical Cloud Workflow Checklist

Test the **30-second video first**, then repeat with the **3-minute video**:

1. **Launch & Privacy Check:**
   - Open **Bayan Studio** (`v6.2 Cloud & Local AI`).
   - Verify header shows `CLOUD·HW` and `Cloud AI + Native Android Media3 (4 GB RAM)`.
   - Verify privacy copy clearly distinguishes local video + local MP4 export from compact extracted audio chunks sent to Zero-Data-Retention Cloud AI.
   - Tick **Cloud AI Audio Consent**.
2. **Import Video:**
   - Tap dropzone → pick `bayan_test_30s_arabic_720p.mp4` via native Android Photo Picker.
   - Confirm instant video preview (`1280×720`, `00:30`) with zero UI freeze.
3. **Native Audio Extraction + Cloud Transcription (Groq Primary / Cloudflare Failover) + English Translation:**
   - Select `Arabic (MSA)` → `English`, start a stopwatch, and tap **Generate Captions & Open Editor**.
   - Record native `MediaExtractor` extraction time (expect `< 1 s` for 30 s, `< 2 s` for 3 min).
   - Record total Cloud AI transcription + translation time until timed Arabic + English captions load.
4. **Edit Subtitles:**
   - Tap a cue, modify English wording, save, test **Undo** & **Redo**, switch **Caption Style Preset** (e.g., `Bilingual` or `TikTok Karaoke`), and scrub playback to confirm live subtitle overlay sync.
5. **Native AndroidX Media3 Hardware MP4 Export + Save & Share:**
   - Open **Export** tab → confirm `Native Android Media3 Hardware (...)` and `720p` default on 4 GB RAM.
   - Time **Export Subtitled MP4** from `0%` to `100%`.
   - Tap **Share / Open** (native Android Share Sheet), save or open in Samsung Video Player / Gallery, and verify burned-in subtitles, Arabic RTL shaping (if bilingual), and synchronized audio.
6. **Repeat Steps 2–5 with `bayan_test_3min_arabic_720p.mp4` (`180 s`, 3 chunks):**
   - Confirm `3/3` native AAC chunks upload cleanly with zero WebView reload, OOM crash, or Media3 hang.

---

## 3. Real Memory Consumption & Crash Capture (Over USB)

Run in a second PowerShell window during **extraction**, **Cloud upload**, and **Media3 export** on the 3-minute video:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"

# Capture real PSS / Native / Dalvik / Graphics RAM usage (MB)
& $adb shell dumpsys meminfo com.bayanstudio.app | Select-String "TOTAL PSS|Native Heap|Dalvik Heap|Graphics|GL mtrack"

# Monitor real crash, Media3, WebView, and low-memory-killer logs
& $adb logcat -c
& $adb logcat -v time | Select-String "BayanMedia|Transformer|MediaCodec|chromium|OutOfMemory|lowmemorykiller|com.bayanstudio.app"
```

### Physical Galaxy A24 Recording Sheet

| Check | 30-Second Clip (`bayan_test_30s_arabic_720p.mp4`) | 3-Minute Stress Clip (`bayan_test_3min_arabic_720p.mp4`) | Acceptance Target |
|---|---|---|---|
| Video Import & Preview | _pending_ | _pending_ | Smooth preview, no freeze |
| Native Audio Extraction | _pending (s)_ | _pending (s)_ | `< 3 s` (`MediaExtractor` remux) |
| Cloud ASR + English Translation | _pending (s)_ | _pending (s)_ | Accurate Arabic + English cues |
| Subtitle Edit / Undo-Redo / Style | _pending_ | _pending_ | Instant overlay & timeline sync |
| Native Media3 Hardware Export | _pending (s)_ | _pending (s)_ | Reaches `100%`, crisp burned-in MP4 |
| Save & Share MP4 | _pending_ | _pending_ | Plays cleanly in Samsung Video Player |
| Peak Total PSS RAM (`dumpsys`) | _pending (MB)_ | _pending (MB)_ | Stable on 4 GB RAM, `0` OOM / crashes |
