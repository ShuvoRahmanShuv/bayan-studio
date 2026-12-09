# Bayan Studio — Privacy Policy & Exact Network Data Flow

**Effective Version:** Bayan Studio v4.0.0 (Public Web, PWA, Windows Desktop, Android App)

This document describes the **actual verified network and storage behavior** of Bayan Studio without exaggerated marketing claims.

---

## 1. What Never Leaves Your Device

In Bayan Studio's default **On-Device AI Mode** (Public Web, PWA, Android App, and Standalone Windows Desktop) and **Local Native Turbo Mode**:

- **Your uploaded videos and audio recordings:** Remain strictly inside your device's RAM and local IndexedDB / local filesystem. They are **never uploaded** to any Bayan Studio server, Cloudflare server, Hugging Face server, or third-party AI API.
- **Your transcribed text, Arabic/Urdu/multilingual subtitles, scholarly glossary, and custom style presets:** Stored locally in your browser's IndexedDB (`bayan_studio_v4_db`) or local SQLite database.
- **Your rendered subtitled MP4 exports:** Encoded completely on your device (WebCodecs H.264/AAC or local FFmpeg QSV/libx264) and saved directly to your device's Downloads / chosen folder.
- **Analytics, Tracking, Accounts & Telemetry:** **None.** Bayan Studio has zero user accounts, zero login walls, zero Google Analytics, zero advertising SDKs, and zero crash-telemetry beacons.

---

## 2. Exact External Network Requests Made (And When)

Bayan Studio is completely transparent about every outbound network request that CAN happen while online:

| Destination | Purpose | When It Happens | Can It Be Blocked Offline? |
|---|---|---|---|
| **Static Web Host** (`*.pages.dev` / GitHub Pages) | Downloads the `~812 KB` Bayan Studio HTML/JS/CSS/icon application shell | First visit & periodic Service Worker background update | Yes — after first load, `sw.js` serves the app shell offline |
| **Hugging Face Hub CDN** (`huggingface.co`, `cdn-lfs*.hf.co`) | Downloads open-source ONNX Whisper / Opus-MT / NLLB-200 model weight files (`42 MB – 870 MB`) | **Only on demand** when you click Download in **AI Models** or process your first video before models are cached | **Yes** — cached permanently in `transformers-cache`; enabling **OFFLINE LOCKED** blocks all remote fetches (`env.allowRemoteModels = false`) |
| **jsDelivr CDN** (`cdn.jsdelivr.net/npm/onnxruntime-web@...`) | Downloads the ONNX Runtime Web `.wasm` engine binary once | First AI model initialization in browser | **Yes** — cached automatically via `env.useWasmCache = true` inside browser Cache API |
| **Google Fonts** (`fonts.googleapis.com`, `fonts.gstatic.com`) | Optional webfont styling (`IBM Plex Sans`, `Noto Naskh Arabic`) | Online page loads | **Yes** — falls back seamlessly to local OS fonts (`Segoe UI`, `Tahoma`, `Arial`) when offline |
| **GitHub Releases** (`github.com/.../releases`) | Only if you manually click the Windows `.exe` or Android `.apk` download link in Settings | User click only | Never automatic |

---

## 3. Data Deletion & Temporary Media Hygiene

- Deleting any project in Bayan Studio immediately removes its source video `Blob`, caption segments, and linked export `Blob`s from IndexedDB (or local disk + SQLite in Native Turbo mode) and revokes active `blob:` object URLs.
- Deleting any AI model in the **AI Models** tab immediately removes its cached entries from `transformers-cache`.
- In Local Native Turbo mode, temporary FFmpeg working directories (`work_dir`) are isolated per job/export and cleaned up automatically after rendering completes or fails.

---

## 4. Security Hardening Summary

- **Zero Secrets in Frontend or Repository:** No API keys, signing keystores, or passwords exist in source code or static bundles.
- **HTTP Security Headers (`frontend/public/_headers`):** Enforces `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless`, `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`.
- **Path-Traversal Prevention:** Both the optional local FastAPI server and the Electron desktop asset server validate resolved file paths against their root directory before serving any file.
- **No Silent Cloud Fallbacks:** Paid cloud APIs (OpenAI, Gemini, Deepgram) are never enabled or silently called; all default providers are 100% on-device.
