# Bayan Studio v3 — Video Subtitle Rendering & Export Architecture

**Verified Host Toolchain:** FFmpeg `9.1-full_build-www.gyan.dev` + FFprobe `9.1` on Windows 11, Intel Core i5-8265U + Intel UHD 620 (`h264_qsv` verified `exit 0`, `h264_mf` verified `exit 0`, `libx264` available, `libass` `ass`/`subtitles` filters compiled with HarfBuzz + FriBidi).

---

## 1. End-to-End Video Processing & Rendering Pipeline

```
Video Upload (MP4/MOV/MKV/WebM)
  ├─► FFprobe Metadata Inspection (width, height, fps, duration, codecs, audio presence)
  ├─► Lossless Audio Extraction (16 kHz mono pcm_s16le WAV; original video untouched)
  ├─► Chunking (overlapping 45s windows for long videos) + Local Whisper ASR (word_timestamps=True)
  ├─► Readability Segmentation (<=42 chars/line, max 2 lines, CPS check, overlap prevention)
  ├─► Local NLLB-200 Translation (dialect-aware FLORES-200 tags) + Custom Glossary Enforcement
  ├─► Word-Level Timing Projection (maps active-word karaoke timing onto translated lines)
  ├─► Interactive Caption Editor (live synced video overlay + visual timeline + style presets)
  └─► FFmpeg Export Queue
        ├─► ASS v4+ Subtitle Compiler (UTF-8 BOM, PlayRes matched to output, bilingual margins, karaoke tags)
        ├─► Hardware-Accelerated Burn-In (`ass=captions.ass:shaping=complex` + `h264_qsv` -> `libx264` fallback)
        ├─► Optional Soft Subtitle Muxing (`-c:s mov_text` in MP4)
        └─► Post-Render FFprobe Validation (stream integrity, non-zero size, duration match)
```

---

## 2. Arabic, Urdu, Persian & Complex Script Rendering (`libass` + HarfBuzz)

Broken Arabic burn-in (disconnected glyphs, reversed word order, misplaced harakat/diacritics, missing glyph boxes) happens when renderers use naive bitmap text (`drawtext`) or `libass` simple shaping. Bayan Studio avoids all of these failure modes:

1. **ASS v4+ with Mandatory `shaping=complex`:** Every FFmpeg burn-in runs inside a clean per-export working directory invoking `ass=captions.ass:shaping=complex` (eliminating Windows drive-letter/space filter escaping issues), forcing **HarfBuzz** OpenType GSUB/GPOS ligature & mark shaping plus **FriBidi** Unicode Bidirectional reordering (UAX #9).
2. **UTF-8 with BOM (`.ass`):** Generated `.ass` scripts are written with `utf-8-sig` (UTF-8 BOM) and `Encoding = 1` in every `[V4+ Styles]` row so Windows `libass` never falls back to ANSI codepage 1252.
3. **BiDi Isolation for Mixed Arabic/Numbers/Latin:** Original RTL lines wrap Arabic/Urdu/Persian runs with Unicode Right-to-Left Embedding (`\u202B...\u202C`) while keeping English translation lines strictly LTR (`\u202A...\u202C`) in a separate ASS style layer.
4. **Verified Multilingual Fonts:** Defaults use Windows 11 Unicode-complete fonts verified on disk (`Segoe UI`, `Tahoma`, `Arial`, `Calibri`, `Georgia`, `Nirmala UI`), automatically selecting an Arabic-capable fallback (`Tahoma` / `Segoe UI`) for RTL tracks and `Nirmala UI` for Bengali/Hindi so glyphs never render as tofu squares (`□`).

---

## 3. Non-Overlapping Bilingual Stacking & Active-Word Karaoke in ASS

- **Coordinate Parity (`PlayResX` / `PlayResY`):** ASS coordinates match the exact output video dimensions (e.g., `1920×1080` landscape, `1080×1920` vertical 9:16 Reels/Shorts, `1080×1080` square), ensuring consistent font sizing and margins across aspect ratios.
- **Zero-Overlap Bilingual Layout:** In `bilingual` mode, the primary (Translated English) track renders in style `Primary` at the user's configured `MarginV`, while the secondary (Original Source, e.g., Arabic RTL) track renders in style `Secondary` at `MarginV + calculated_primary_block_height + line_gap`, guaranteeing clean vertical separation with zero collision even on 2-line captions.
- **Active-Word Highlighting (Karaoke):** When `active_word_highlight=true`, `ass_renderer.py` emits per-word timed ASS `Dialogue` layers where the currently spoken word uses the user's `highlight_color` (`\c&HBBGGRR&`) and subtle scale emphasis (`\fscx106\fscy106`), while surrounding words stay in `text_color`. This reproduces exact CapCut/Captions-style active-word highlighting cleanly inside `libass` without relying on broken `\kf` wipe-fill artifacts on RTL Arabic scripts!
- **Animations:** Supports `none`, `fade` (`\fad(120,100)`), `pop` (`\fscx92\fscy92\t(0,110,\fscx100\fscy100)`), and `karaoke` (active-word color pop).

---

## 4. Hardware Encoding (`h264_qsv`) & Automatic CPU Fallback (`libx264`)

| Encoder Option | FFmpeg Flags | Observed Availability on Intel UHD 620 | Fallback Strategy |
|---|---|---|---|
| **Auto / Intel Quick Sync (`h264_qsv`) ★** | `-c:v h264_qsv -global_quality 20 -look_ahead 0 -pix_fmt nv12` | **Verified `exit 0`** | If QSV fails on an exotic source stream, exporter transparently retries once with `libx264` and logs `encoder_used="libx264 (fallback)"` |
| **Software H.264 (`libx264`)** | `-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -movflags +faststart` | **Verified `exit 0`** | Always available; universally compatible across YouTube, TikTok, Instagram, WhatsApp, VLC, Windows Media Player |

- **Resolution & Even-Dimension Guard:** Supports `original`, `1080p`, and `720p`. Preserves aspect ratio (landscape scales height to `1080`/`720` with width `-2`; vertical 9:16 scales width to `1080`/`720` with height `-2`) so H.264 `yuv420p`/`nv12` never rejects odd pixel dimensions.
- **Audio Preservation:** Uses `-c:a copy` when source audio is MP4-compatible (`aac`/`mp3`), otherwise transcodes cleanly to `-c:a aac -b:a 192k`.
- **Progress, Cancellation & Validation:** Runs FFmpeg with `-progress pipe:1`, streams real-time percentage into the SQLite export queue, kills FFmpeg cleanly on Cancel, and runs `ffprobe` on the finished MP4 before marking `completed`.
