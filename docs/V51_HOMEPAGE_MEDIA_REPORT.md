# Bayan Studio v5.1 — Homepage Media & Licensing Report

**Live Origin:** `https://bayan-studio.pages.dev/`  
**Total Production Video Assets:** 6 (`hero-bg` + 5 real subtitled multilingual Bayan Studio demonstrations), each delivered in **VP9 WebM**, broadcast-safe **H.264 MP4 (`yuv420p`, `tv` range, `bt709`, `+faststart`)**, and optimized **JPEG poster**.

---

## 1. Asset Inventory & Verified `ffprobe` Specifications

| Asset Slug | Role & Aspect | Spoken Audio & Preset | Duration | WebM Size | MP4 Size | Poster | `ffprobe` Stream Verification |
|---|---|---|---:|---:|---:|---:|---|
| `hero-bg` | 3-scene looping Hero Background (`16:9`) | Muted (`-an`) cinema montage | `11.04 s` | `303.0 KB` | `509.6 KB` | `57.8 KB` | `h264, 1280×720, yuv420p, tv, bt709` |
| `demo1-arabic-doc` | **Demo 1:** Arabic MSA → English (`16:9`) | `ar-SA-HamedNeural` · `documentary_editorial` | `12.07 s` | `536.7 KB` | `664.7 KB` | `52.3 KB` | `h264, 960×540, yuv420p, tv, bt709` |
| `demo2-bilingual-rtl` | **Demo 2:** Bilingual Arabic + EN (`9:16`) | `ar-SA-HamedNeural` · `lecture_bilingual` | `10.17 s` | `292.7 KB` | `434.0 KB` | `35.8 KB` | `h264, 540×960, yuv420p, tv, bt709` |
| `demo3-tiktok-karaoke` | **Demo 3:** Active-Word Karaoke (`9:16`) | `en-US-AndrewNeural` · `tiktok_karaoke` | `7.25 s` | `253.9 KB` | `329.5 KB` | `29.7 KB` | `h264, 540×960, yuv420p, tv, bt709` |
| `demo4-bengali-podcast` | **Demo 4:** Bengali → English (`16:9`) | `bn-BD-NabanitaNeural` · `youtube_clean` | `11.90 s` | `250.8 KB` | `369.1 KB` | `31.4 KB` | `h264, 960×540, yuv420p, tv, bt709` |
| `demo5-urdu-short` | **Demo 5:** Urdu → English (`9:16`) | `ur-PK-AsadNeural` · `shorts_pill` | `10.57 s` | `182.5 KB` | `406.4 KB` | `17.6 KB` | `h264, 540×960, yuv420p, tv, bt709` |

**Combined WebM Payload (All 6 Videos):** `1,819.6 KB` (`1.78 MB`) — and only `~303 KB` loads on initial hero view; all 5 demo videos lazy-load via `IntersectionObserver` (`preload="none"`).

---

## 2. How Real Product Results Were Produced

Every demonstration video's subtitle track was generated directly using Bayan Studio's own subtitle renderer (`backend/app/ass_renderer.py` -> `generate_ass_document()`) with its built-in presets (`documentary_editorial`, `lecture_bilingual`, `tiktok_karaoke`, `youtube_clean`, `shorts_pill`) and burned permanently into video frames via **FFmpeg 9.1 `libass` (HarfBuzz Arabic RTL cursive shaping + `\kf` karaoke sweeps)**:
- **Zero fabricated religious quotations:** Demo 1 uses verified historical biography (Imam Ibn Taymiyyah's birth in Harran in 661 AH and move to Damascus); Demo 2 uses respectful general Arabic educational prose.
- **Real spoken multilingual audio:** Clicking **Unmute** on any card or opening the Cinema Lightbox plays genuine spoken Arabic, Bengali, Urdu, or English synchronized with the burned-in captions.

---

## 3. Source Footage & Licensing Provenance

- **Visual Cinema Plates (`demo1`–`demo5`):** 100% original, bespoke editorial studio visuals created specifically for Bayan Studio v5.1 (zero copyrighted third-party creator clips, zero Captions.ai assets, zero stock watermark risk, zero human faces).
- **Motion & Finishing:** Animated locally with FFmpeg `zoompan`, smooth `xfade` cross-dissolves, calibrated obsidian grading, radial vignette, and subtle optical film grain.
- **Spoken Demo Narration:** Synthesized cleanly for multilingual demonstration via Microsoft Edge neural TTS (`edge_tts`), loudness-normalized to `-16 LUFS` (`<= -1.5 dBTP`).
- **Fonts:** System broadcast fonts (`Georgia`, `Tahoma`, `Segoe UI`, `Arial`) + Google Fonts (`Instrument Serif`, `Plus Jakarta Sans`, `Noto Naskh Arabic`, `IBM Plex Mono`).
