# Bayan Studio — Progressive Web App (PWA) Installation & Offline Guide

Bayan Studio is a full **Progressive Web App (PWA)** backed by a Web App Manifest (`manifest.webmanifest`), custom Black & Gold adaptive icons, and a production Service Worker (`sw.js`). Users can install it directly from Chrome/Edge on Android, Windows, macOS, or Linux with **zero app store fees**.

---

## 1. Installing on Android (Chrome / Edge / Brave)

1. Open the public Bayan Studio HTTPS URL in **Google Chrome** on Android.
2. Tap the **Install App** button in Bayan Studio's top bar (triggered cleanly via standard `beforeinstallprompt`), **or** tap Chrome's `⋮` menu -> **Add to Home screen** -> **Install**.
3. Bayan Studio installs with its standalone launch window (no browser address bar), custom Black & Gold icon, and midnight-navy splash screen (`#090D16`).

## 2. Installing on Windows / macOS / Linux Desktop (Chrome / Edge)

1. Open the public Bayan Studio URL in **Chrome** or **Microsoft Edge**.
2. Click **Install App** in Bayan Studio's top bar (or click the **Install icon** in the browser address bar).
3. Bayan Studio appears as a standalone Start Menu / desktop application window.

---

## 3. Understanding the Three Offline Readiness States

Bayan Studio never hides offline requirements behind a misleading single badge. The Home screen displays three distinct live status pills:

| Pill | What It Means | How It Becomes Ready |
|---|---|---|
| **App Shell Offline** | `index.html`, JS/CSS bundles, manifest, and icons are cached inside `bayan-studio-shell-v4` by `sw.js`. Opening the app without internet loads the complete Studio UI instead of a browser offline error. | Automatically cached on first visit (takes `< 2 seconds`). |
| **AI Models Offline** | Both a Speech Recognition model (Whisper) and a Translation model (Opus-MT or NLLB-200) + ONNX WASM binary are cached inside the browser's persistent Cache API (`transformers-cache`). | Pre-download from the **AI Models** tab once, or process your first video while online. |
| **Full Video Workflow Offline** | Both App Shell AND AI Models are cached locally. You can turn on **Airplane Mode** or click **OFFLINE LOCKED** in the top bar and still upload videos, transcribe, translate, edit subtitles, and export burned-in MP4 videos with zero internet access. | Ready automatically once App Shell + AI Models are cached. |

---

## 4. Storage, Cache Management & Offline Troubleshooting

- **Manage or Delete Models Anytime:** Open **AI Models** -> click **Remove Cache** on any model to reclaim storage immediately.
- **Strict Offline Lock:** Click `LOCAL · AUTO-CACHE` in the top bar to switch to `OFFLINE LOCKED`. When locked, Bayan Studio blocks all outbound Hugging Face model fetches and runs strictly from cached local weights.
- **Incognito / Private Mode Limitation:** Private browsing tabs restrict Cache API / IndexedDB persistence and evict models when closed. Always install and cache models in a normal browser profile.
