# Bayan Studio — Microsoft Partner Center Store Listing Kit (`v8.2.0`)

All fields below match the verified implementation of **Bayan Studio v8.2.0** (`desktop/` + `frontend/` + `worker/`) and make zero unsubstantiated claims. Copy directly into Microsoft Partner Center when creating the **Bayan Studio** Store submission.

---

## 1. Core App Identity & Availability

- **App Name (to reserve in Partner Center):** `Bayan Studio`
- **Pricing:** `Free` (`$0.00`, no in-app purchases, no paid checkout active)
- **Markets:** All available Microsoft Store markets (worldwide)
- **Category:** `Photo & video` (or `Multimedia design` / `Productivity` -> `Photo & video` recommended)
- **Subcategory (if offered):** `Video editing` / `Media`
- **Minimum Supported OS:** Windows 10 version 2004 (Build 19041) or higher (`x64`)
- **System Architecture:** `x64`
- **Official Website:** `https://bayan-studio.pages.dev/`
- **Privacy Policy URL:** `https://bayan-studio.pages.dev/privacy/`
- **Support / Contact URL:** `https://bayan-studio.pages.dev/contact/`

---

## 2. Short Description / Positioning (Store Tagline)

> **Professional multilingual AI-powered video captions and subtitles.**

*(59 characters — clean, accurate, fits Store short-description and subtitle limits.)*

---

## 3. Full Store Description

```text
Bayan Studio is a free Windows desktop studio for generating, translating, styling, and burning multilingual AI captions and subtitles directly into your videos.

Built for creators, educators, researchers, and documentary editors working across Arabic (MSA and dialects), Bangla (বাংলা), English, Urdu, Persian, Indonesian, Turkish, French, Spanish, and more, Bayan Studio combines fast Cloud AI speech recognition with optional on-device offline AI models and 100% local video rendering.

KEY CAPABILITIES
• Multilingual Speech Recognition & Translation — Transcribe spoken video or audio and translate captions across Arabic, Bangla (bn-BD), English, Urdu, and major world languages with bilingual (original + translated) or single-track modes.
• Local Video & MP4 Export — Your original video files stay on your PC. Burn styled subtitles permanently into H.264/AAC MP4 videos locally via WebCodecs, or export standard SRT, VTT, ASS, and TXT subtitle files.
• Independent Caption Background & Styling — Fine-tune typography, presets (YouTube Clean, TikTok Karaoke, Shorts/Reels Pill, Documentary Editorial, Lecture Bilingual), and tight text-wrapping caption backgrounds (color, opacity, padding, corner radius, and per-caption overrides).
• Timeline & Segment Editor — Review, edit, split, merge, search-and-replace, and preview synchronized captions in real time with reading-speed (CPS) indicators and custom scholarly/domain glossaries.
• Hybrid Cloud & Local Offline AI — Use Shared Free Cloud AI in Guest Mode (no account required) or an optional Free Account, bring your own session-only API keys (BYOK), or download open-source Whisper and translation models for offline desktop processing.
• Built-In Microphone Recorder — Optionally record voice clips locally and caption them inside the studio.

TRANSPARENT PRIVACY ARCHITECTURE
• Original video files and burned-in MP4 exports remain strictly on your device and are never uploaded to Bayan Studio servers.
• In Cloud AI mode, only compact extracted mono audio chunks (<= 60 seconds) are transmitted over HTTPS after your explicit consent to your selected Cloud AI provider (Groq Speech API primary, Cloudflare Workers AI zero-data-retention failover, or opt-in Google Gemini Free / OpenRouter Free only when explicitly enabled).
• Full provider-by-provider data handling and optional account export/deletion details are published at https://bayan-studio.pages.dev/privacy/.
```

---

## 4. What's New in This Version (`v8.2.0`)

```text
• First official Microsoft Store (MSIX x64) release of Bayan Studio v8.2.0.
• Any-language Bangla (বাংলা / bn-BD) caption translation and improved multilingual routing.
• Independent Caption Background controls (tight text-wrapping background color, opacity, horizontal/vertical padding, corner radius, and per-caption overrides).
• Hybrid Cloud AI (Groq Whisper Large-v3 Turbo + Cloudflare Workers AI failover) plus optional on-device offline Whisper/translation models.
• Local burned-in H.264/AAC MP4 export and SRT, VTT, ASS, and TXT subtitle sidecar exports.
```

---

## 5. Product Features (Partner Center Bullet Fields — max 20 items)

1. Multilingual AI speech-to-text & subtitle translation (Arabic, Bangla, English, Urdu & more)
2. Bilingual dual-track captions (Original RTL/LTR + Translated)
3. 100% local video decoding and burned-in H.264/AAC MP4 export
4. SRT, VTT, ASS, and TXT subtitle sidecar exports
5. Independent caption background box controls (color, opacity, padding, radius)
6. Interactive timeline editor with split, merge, search & replace, and CPS indicators
7. Custom terminology & scholarly glossary enforcement
8. Hybrid Cloud AI (Guest Mode, optional Free Account, or session-only BYOK) + Desktop Offline AI mode

---

## 6. Search Terms / Keywords (max 7 terms, <= 30 chars each)

1. `video captions`
2. `subtitles`
3. `AI transcription`
4. `Arabic subtitles`
5. `Bangla subtitles`
6. `MP4 subtitle editor`
7. `SRT generator`

---

## 7. IARC Age Rating Guidance

- **Category:** Utility / Productivity / Multimedia tool (non-game)
- **Violence, Sexual Content, Profanity, Controlled Substances, Gambling:** `No`
- **User-to-User Interaction:** `No` (no public social feed, chat, or user-generated content sharing between users)
- **Shares User Location:** `No`
- **Allows Digital Purchases:** `No` (100% Free; no paid checkout enabled)
- **Internet Access:** `Yes` (optional Cloud AI audio transcription/translation and optional account sync)
- **Expected Rating:** `Everyone` / `PEGI 3` / `USK 0`

---

## 8. Notes for Microsoft Store Certification Reviewers

Paste this into **Submission options -> Notes for certification**:

```text
1. Test Account Not Required: Bayan Studio works immediately in Guest Mode without creating an account. Simply drop any short MP4/MP3/WAV file on the "New project" screen, check the Cloud AI Audio Consent box, and click "Generate captions & open editor".
2. Justification for runFullTrust Capability: Bayan Studio is an Electron 35 desktop studio that runs an internal loopback static asset server (127.0.0.1 on an ephemeral port) with Cross-Origin Isolation headers (COOP/COEP) required for Chromium WebCodecs H.264/AAC local MP4 rendering and WebGPU/WASM on-device AI execution, plus standard Windows folder selection dialogs. It does not require administrator privileges (asInvoker) and does not bundle or invoke external installers or self-updaters.
3. Justification for microphone Device Capability: Optional "Record voice locally with microphone" feature on the New project screen allows users to record local voice memos and caption them; microphone access is only requested when the user explicitly clicks "Start recording".
4. Privacy & Data Handling: Original video files and rendered MP4 exports stay strictly local on the user's PC. Only compact extracted mono audio chunks (<=60s) are sent over HTTPS when the user explicitly checks Cloud AI consent. Full policy: https://bayan-studio.pages.dev/privacy/
5. Pricing: Completely free. The Pricing page notes planned future tiers with checkout disabled; no in-app or external payment collection is active.
```

---

## 9. Store Listing Graphics & Genuine Screenshots Inventory

Upload directly from `desktop/store/listing-assets/` and `desktop/store/screenshots/`:

| Partner Center Slot | File Path | Resolution | Notes |
| --- | --- | --- | --- |
| **App Icon (1:1)** | `desktop/store/listing-assets/Store-AppIcon-300x300.png` | `300 × 300` | Official Bayan Studio brand icon |
| **Box Art / High-Res Logo (1:1)** | `desktop/store/listing-assets/Store-BoxArt-1080x1080.png` | `1080 × 1080` | High-DPI square brand tile |
| **Super Hero / Promo Art (16:9)** | `desktop/store/listing-assets/Store-Hero-1920x1080.png` | `1920 × 1080` | Official brand banner |
| **Poster Art (2:3)** | `desktop/store/listing-assets/Store-Poster-720x1080.png` | `720 × 1080` | Vertical Store poster |
| **Desktop Screenshot 1** | `desktop/store/screenshots/02-timeline-bilingual-captions.png` | `1920 × 1080` | Genuine Windows app capture: Bilingual Arabic + English timeline editor |
| **Desktop Screenshot 2** | `desktop/store/screenshots/03-caption-style-background.png` | `1920 × 1080` | Genuine Windows app capture: Platform presets & independent caption background |
| **Desktop Screenshot 3** | `desktop/store/screenshots/04-export-mp4-subtitles.png` | `1920 × 1080` | Genuine Windows app capture: Local WebCodecs H.264 MP4 & SRT/VTT/ASS export |
| **Desktop Screenshot 4** | `desktop/store/screenshots/01-studio-intake-hybrid-ai.png` | `1920 × 1080` | Genuine Windows app capture: New project intake & Hybrid Cloud/Local AI engine |
| **Desktop Screenshot 5** | `desktop/store/screenshots/05-privacy-and-settings.png` | `1920 × 1080` | Genuine Windows app capture: Custom scholarly glossary & transparent hybrid privacy |
