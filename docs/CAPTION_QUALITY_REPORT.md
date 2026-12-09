# Bayan Studio v3 — Caption Quality, Synchronization & Burn-In Render Report

**Test Machine:** HP EliteBook 840 G6 (Intel Core i5-8265U 4C/8T CPU, 16 GB RAM, Intel UHD 620 iGPU, Windows 11)  
**Test Mode:** Strict Offline Mode (`offline_mode=true`, verified remote downloads blocked with HTTP `400`)  
**Models Used:** `whisper-large-v3-turbo` (`CTranslate2 int8`, `word_timestamps=True`) + `nllb-200-distilled-600M-ct2-int8`  
**Render Pipeline:** FFmpeg `9.1` (`libass` + HarfBuzz + FriBidi, filter `ass=captions.ass:shaping=complex`) + Intel Quick Sync (`h264_qsv`, automatic `libx264` fallback)

---

## 1. End-to-End Video Acceptance Results (Phase 9 Suite)

All 8 mandatory real-video tests executed via `backend/tests/run_v3_acceptance_tests.py` against the live FastAPI server (`http://127.0.0.1:8000`) and passed with exit code `0`:

| Test | Input Video (1280×720 HD) | AI Pipeline Time | Render Time | Encoder | Segments / Words | Output MP4 Size | `ffprobe` Streams | Visual Frame Inspection |
|---|---|---:|---:|---|---:|---:|---|---|
| **TEST 1** | Arabic MSA (`13.75 s`) | `61.51 s` *(cold load)* | `2.97 s` | `h264_qsv` | `2` segs / `22` words | `281,114 B` | `h264` `yuv420p` + `aac` + `1` soft `mov_text` | Crisp `youtube_clean` white box, balanced 2-line English |
| **TEST 2** | Egyptian Arabic (`8.16 s`) | `31.17 s` | `~2.5 s` | `h264_qsv` | `3` segs | `199,366 B` | `h264` `yuv420p` + `aac` | Verified readable `translated` MP4 |
| **TEST 3** | Urdu RTL (`5.21 s`) | `29.36 s` | `~2.5 s` | `h264_qsv` | `1` seg | `136,682 B` | `h264` `yuv420p` + `aac` | Connected HarfBuzz Urdu cursive (`ے`, `ہ`, `ک`, `ں`) above balanced English, zero overlap |
| **TEST 4** | Long Arabic (`92.09 s`) | `119.52 s` (`1.30×` RT) | `10.00 s` (`9.2×` RT) | `h264_qsv` | `3` chunks -> `22` segs | `1,673,791 B` | `h264` `yuv420p` + `aac` | Strictly monotonic, zero timestamp overlaps |
| **TEST 5** | Manual Edit + TikTok Karaoke (`13.75 s`) | Re-export only | `2.95 s` | `h264_qsv` | `2` segs (cue 1 edited) | `417,409 B` | `h264` `yuv420p` + `aac` | `[Edited]` text verified; active word `Taymiyyah` popped in `#FACC15` gold (`108%` scale) |
| **TEST 6** | Bilingual Arabic RTL + English (`13.75 s`) | Re-export only | `2.41 s` *(balanced wrap)* | `h264_qsv` | `2` segs | `323,176 B` | `h264` `yuv420p` + `aac` + `1` soft `mov_text` | Connected Arabic RTL + `661` LTR bidi, balanced 2-line English, zero overlap |
| **TEST 7** | Strict Offline Lock | Immediate | — | Verified | — | — | `h264_qsv` / `h264_mf` / `libx264` ready | Model download rejected with HTTP `400` |
| **TEST 8** | Automated `ffprobe` + Pixel Frame Inspection | — | — | All 6 MP4s | All valid | All non-zero | Zero `yuvj420p`, zero missing audio | 4/4 PNG proof frames visually audited |

---

## 2. Word-Level Timing, Segmentation & Readability Engineering

1. **Word-Timestamp Extraction (`backend/app/providers/local_whisper.py`):**
   - `faster-whisper` runs with `word_timestamps=True`, preserving per-word `start_sec`, `end_sec`, and token `probability` in SQLite (`words_json`).
   - On TEST 1 (`13.75 s` Arabic MSA), Whisper recovered **22 exact word timestamps** covering `ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم` (`WER 16.67%` vs. fully vocalized reference due to unvocalized Arabic orthography normalization; every key proper noun and numeral `ابن تيمية`, `حران`, `661`, `دمشق`, `القرآن الكريم` matched verbatim).
2. **Pause & Number-Aware Resegmentation (`backend/app/subtitle_sync.py`):**
   - `resegment_with_word_timings()` groups long speech runs into subtitle cues respecting pause boundaries, max characters per cue, and minimum/maximum duration (`0.8 s – 6.0 s`).
   - **Real Failure Caught & Fixed During Phase 9:** An initial run split between `661` and `للهجرة`, creating an orphan 1-word cue (`"For immigration."`). We added two deterministic guards: never break immediately after a bare numeric token (`prev_is_number`) and avoid 1–2 word tail orphans (`avoid_orphan`). Subsequent TEST 1 produced 2 natural sentence-level cues with `661 AH` intact.
3. **Reading Speed (CPS) & Monotonicity Enforcement:**
   - Every cue computes real Characters Per Second (`cps = chars / duration_sec`) and flags fast cues (`> 20 CPS` warning, `> 24 CPS` critical) directly inside the Caption Editor inspector.
   - `enforce_monotonic_non_overlapping()` guarantees zero cue overlaps across all 22 cues of the 92-second multi-chunk TEST 4 video.
4. **Broadcast Balanced 2-Line Wrapping (`backend/app/ass_renderer.py`):**
   - **Real Visual Defect Caught & Fixed During Frame Inspection:** On the initial TEST 6 Bilingual proof frame (`test6_bilingual_arabic_english.png`), greedy line wrapping left `"AH."` alone on line 2 (`Imam Ibn Taymiyyah was born in the city of Harran, 661` / `AH.`).
   - Replaced greedy 2-line wrapping with broadcast balanced splitting (`_wrap_text_lines` minimizing `abs(len(left) - len(right))` plus orphan and number-split penalties). Re-exporting `exports/BAYAN_STUDIO_PROOF_Arabic_Bilingual.mp4` (`2.41 s` via `h264_qsv`) produced symmetrical wrapping:
     - Line 1: `Imam Ibn Taymiyyah was born` (27 chars)
     - Line 2: `in the city of Harran, 661 AH.` (30 chars)

---

## 3. RTL Complex Script Shaping & Visual Verification

All four proof frames saved in `backend/tests/fixtures_generated/proof_frames/` were directly visually inspected:

- **`test1_arabic_msa_english.png` (`youtube_clean`):** High-contrast white `Segoe UI` inside a dark translucent studio box in the lower title-safe area; clean margins and crisp anti-aliasing.
- **`test6_bilingual_arabic_english.png` (`lecture_bilingual` -> `exports/BAYAN_STUDIO_PROOF_Arabic_Bilingual.mp4`):**
  - HarfBuzz `ass=captions.ass:shaping=complex` rendered `ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة` with connected cursive glyphs, proper hamza/ligature placement (`الإمام`, `للهجرة`), and clean LTR embedding for `661`.
  - Independent `Secondary` and `Primary` ASS styles separated Arabic (warm champagne `#F3E7C9`, upper safe row) and English (crisp white `#FFFFFF`, lower safe row) with generous vertical clearance and zero overlap.
- **`test5_edited_tiktok_karaoke.png` (`tiktok_karaoke`):**
  - Confirmed manual edit persistence (`Imam Ibn Taymiyyah [Edited] — Born in Harran (661 AH)`), thick outline without background box, and active-word karaoke highlight on `Taymiyyah` in `#FACC15` gold with `108%` scale pop at `t = 1.8 s`.
- **`test3_urdu_bilingual.png` (`lecture_bilingual`, Urdu RTL):**
  - Confirmed connected Urdu Perso-Arabic glyphs (`علم حاصل کرنا ہر انسان کے لیے بہت ضروری ہے کیونکہ` / `علم روشنی ہے`) with zero tofu boxes, zero reversed characters, and balanced English beneath (`Acquiring knowledge is essential for every human being` / `because knowledge is light.`).

---

## 4. Known Captioning Boundaries

- **Translated Karaoke Timing Is Projected, Not Cross-Lingually Forced-Aligned:** Source speech words carry exact Whisper timestamps; English translated words inside TikTok Karaoke mode are proportionally projected across each cue's span (`project_translated_word_timings()`), weighted by character length and punctuation pauses. Because Arabic/Urdu syntax reverses clause order relative to English, per-word English highlight is smooth and readable rather than acoustically identical to the spoken Arabic word boundary.
- **Speaker Diarization:** Bayan Studio exposes speaker labels in the editor and ASS/SRT/VTT exports, while fully automated neural speaker diarization (`pyannote-audio`) remains out of default scope to avoid heavy PyTorch/HuggingFace token dependencies on CPU-only laptops.
