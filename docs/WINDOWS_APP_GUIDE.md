# Bayan Studio — Windows Desktop Application Guide (`BayanStudio-Setup.exe`)

Bayan Studio ships as a standalone, installable Windows 64-bit desktop application (`BayanStudio-Setup.exe`) requiring **zero PowerShell commands**, **zero manual Uvicorn management**, **zero Python installation on fresh PCs**, and **zero paid subscriptions**.

---

## 1. Tauri vs. Electron Architecture Evaluation

Before building `desktop/`, we evaluated **Tauri 2.0** against **Electron 35 + `electron-builder` (NSIS)**:

| Criterion | Tauri 2.0 | Electron 35 + NSIS ★ Selected |
|---|---|---|
| **Installer Size** | Smaller (`~12–20 MB`) | `87.44 MB` (`BayanStudio-Setup.exe`) — well inside GitHub Releases' `2 GiB` free limit |
| **Build Prerequisites on Windows** | Requires **Rust (`rustc`/`cargo`) + Microsoft Visual Studio C++ Build Tools (`~4–6 GB`)** — not installed on target machine | Requires **Node.js only** (zero C++ toolchain, zero Rust) |
| **WebGPU / WebCodecs / COOP-COEP Consistency** | Depends on host Windows Edge WebView2 version; subtle COOP/COEP custom protocol quirks | Bundles modern **Chromium (Electron 35.7.5)** with deterministic **WebGPU, WASM SIMD, WebCodecs H.264/AAC, IndexedDB, and Cache API** via an internal loopback COOP/COEP server |
| **Silent Local Turbo Sidecar** | Supported via sidecar config | Supported cleanly via `child_process.spawn(..., { windowsHide: true })` with automatic cleanup on app exit |
| **Operating Cost** | \$0 | \$0 (MIT license; distributed via free GitHub Releases) |

**Decision:** Electron 35 + NSIS builds a reproducible, completely self-contained `BayanStudio-Setup.exe` (`87.44 MB`) immediately with zero C++ toolchain bloat while guaranteeing modern WebCodecs MP4 burn-in on every Windows 10/11 PC.

---

## 2. How the Desktop App Works (Two Automatic Modes)

1. **Standalone Mode (Any Fresh Windows 10/11 PC — Default):**
   - Double-click **Bayan Studio** from Start Menu or Desktop.
   - Electron starts an internal loopback asset server (`127.0.0.1:<ephemeral-port>`) with Cross-Origin Isolation headers (`COOP: same-origin`, `COEP: credentialless`).
   - All AI transcription (`@huggingface/transformers` Whisper), translation (`Opus-MT` / `NLLB-200` + Scholarly Glossary), caption styling, and H.264 + AAC MP4 export (`WebCodecs` + `mp4-muxer`) run **100% locally inside the desktop window** with zero external servers and zero Python needed.
2. **Automatic Native Turbo Sidecar Mode (Power Users / Developer PC):**
   - If the local Python `backend\.venv` (`faster-whisper` CTranslate2 + `NLLB-200` + `FFmpeg/libass/h264_qsv`) is present next to the app or already running, `desktop/main.cjs` automatically detects or launches it silently (`windowsHide: true`, zero terminal popup!) and terminates it cleanly when you close the window — giving `~9.2×` real-time Intel Quick Sync MP4 rendering!

---

## 3. Installing & Running on Windows

1. Download **`BayanStudio-Setup.exe`** (`87.44 MB`) from Bayan Studio's free GitHub Releases page (or `dist-desktop/BayanStudio-Setup.exe`).
2. Run `BayanStudio-Setup.exe`.
   - *Windows SmartScreen Note:* Because Bayan Studio is distributed at **\$0** without a paid commercial Authenticode EV code-signing certificate (`$200–$500/year`), Windows Defender SmartScreen may show *"Windows protected your PC"* on unsigned indie installers. Click **More info -> Run anyway** after verifying the release SHA-256 checksum on GitHub Releases.
3. Choose installation folder -> Desktop & Start Menu shortcuts are created automatically.
4. Launch **Bayan Studio** — upload a video, pick Lightweight / Balanced / High Accuracy mode, edit captions, and export your MP4!

---

## 4. Rebuilding the Installer from Source

```powershell
# 1. Build latest v4 production web bundle
cd frontend
npm.cmd run build

# 2. Build BayanStudio-Setup.exe (x64 NSIS)
cd ..\desktop
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npm.cmd run build:win
# Output: ..\dist-desktop\BayanStudio-Setup.exe
```
