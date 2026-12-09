# Bayan Studio — Free-Tier Limitations & Hardware Boundaries

Bayan Studio operates at **\$0/month** by offloading AI inference and video rendering to each user's own hardware and using zero-card free static/release hosts. This document states the real operational limits honestly without marketing exaggeration.

---

## 1. Free Infrastructure Limits

| Component | Provider | Real Free Limit | What Happens If Exceeded | Mitigation Built Into Bayan Studio |
|---|---|---|---|---|
| **Public Website & PWA** | Cloudflare Pages Free | Unlimited static bandwidth; **500 builds/month**; **25 MiB max per static file**; 20,000 files/site | Builds above 500/mo wait until next billing cycle; files > 25 MiB fail deployment | App bundle stays under `~2 MB`; zero model weights committed to Cloudflare Pages |
| **Backup Static Mirror** | GitHub Pages Free | **100 GB/month** soft bandwidth; **non-commercial only**; no native COOP/COEP headers | Soft rate-limiting (`429`) or warning email; never auto-billed | Use Cloudflare Pages as primary public URL; GitHub Pages strictly as non-commercial open-source mirror |
| **Model Weights CDN** | Hugging Face Hub Free | Free public egress; per-IP 5-minute API/resolver rate limits | HTTP `429` temporarily if one IP spams downloads | Browser caches every ONNX model permanently in **Cache API** (`transformers-cache`) — downloaded **once per device**, reusable offline |
| **Installers & APKs** | GitHub Releases Free | **2 GiB max per individual file**; up to 1,000 assets/release; unlimited bandwidth | Uploads > 2 GiB rejected at publish time | `BayanStudio-Setup.exe` (`~90–130 MB`) and `BayanStudio-Android.apk` (`~8–15 MB`) stay well below 2 GiB |
| **Android Store Listing** | Google Play Console | **Requires \$25 one-time fee** + credit/debit card + 12 testers × 14 days (personal) | Cannot list publicly on Google Play for \$0 | Free distribution via **Installable Android PWA** + **Signed APK on GitHub Releases** (`.aab` also built for future use) |

---

## 2. Browser & On-Device Hardware Limitations

On-device browser AI avoids server bills, but inherits real browser sandbox and device RAM limits:

| Device Class | Recommended Bayan Studio Mode | Expected Download Size | RAM Requirement | Video Burn-In Support | Honest Limitations |
|---|---|---:|---:|---|---|
| **Entry-Level Android Phone (3–4 GB RAM, no WebGPU)** | **Lightweight Mode** (`whisper-tiny` q8 + `opus-mt-ar-en` q8) | `~145 MB` total | `~600–900 MB` | Canvas + `WebCodecs` H.264 MP4 (Chrome 94+) or `MediaRecorder` fallback | `whisper-tiny` has lower colloquial Arabic accuracy than `small` / `large-v3-turbo`; long >5 min videos may run slowly on low-end mobile CPUs; `NLLB-200` (`853 MB`) is NOT recommended on <= 4 GB phones |
| **Mid-Range / Modern Smartphone (6–8 GB RAM) or Standard Laptop (8–16 GB RAM, CPU/WASM)** | **Balanced Mode (Default)** (`whisper-small` q8 + `opus-mt-ar-en` q8 or `nllb-200-distilled-600M` quantized) | `~343 MB` (Arabic fast) or `~1.09 GB` (200-language NLLB) | `~1.5–2.8 GB` | Hardware `WebCodecs` H.264 + AAC MP4 (`mp4-muxer`) | First-time download takes 1–3 minutes on standard broadband, then works 100% offline. Multi-minute 1080p burn-in takes ~0.5×–1.5× video duration depending on CPU/GPU |
| **Powerful Desktop / WebGPU Laptop (8+ GB RAM + WebGPU GPU)** | **High Accuracy Mode** (`whisper-large-v3-turbo` q4f16 + `nllb-200-distilled-600M` quantized) | `~1.39 GB` total | `~2.8–4.0 GB` | Fast hardware `WebCodecs` H.264 MP4 | Requires WebGPU-capable Chromium/Edge/Safari; falls back automatically to WASM if WebGPU adapter fails |
| **Windows Desktop App with Optional Local Python/FFmpeg Engine** | **Turbo Native Engine** (`faster-whisper large-v3-turbo` CT2 + `NLLB-200` + `FFmpeg/libass/h264_qsv`) | Local disk models | `~3.0 GB` | Native `h264_qsv` (`~9.2×` real-time on Intel UHD 620) | Best option for long lectures (10–60+ min) and batch scholarly documentary production |
| **Unsupported / Legacy Browsers** (e.g., iOS Safari < 16.4, old Android WebView < 94, private/incognito with tiny storage quota) | **Compatibility Warning Shown** | — | — | Video export falls back to `MediaRecorder` or `.srt`/`.ass`/`.vtt` download | Browser storage eviction in Incognito prevents offline model caching; Bayan Studio detects missing WebAssembly/WebCodecs/Storage APIs up front and displays an honest warning instead of crashing |

---

## 3. Model Licensing Notices

- **OpenAI Whisper (`whisper-tiny`, `base`, `small`, `large-v3-turbo`):** `MIT License` (commercial & non-commercial permitted).
- **Helsinki-NLP `opus-mt-ar-en` (Lightweight Arabic->English):** `Apache-2.0` / `CC-BY-4.0` (commercial & non-commercial permitted with attribution).
- **Meta `NLLB-200-distilled-600M`:** **`CC-BY-NC-4.0` (Non-Commercial License).** Bayan Studio is distributed as a free, non-commercial community tool. Anyone repurposing Bayan Studio for commercial SaaS must replace `NLLB-200` with an `Apache-2.0` / `MIT` translation model (such as `opus-mt-*` or `M2M100`).
