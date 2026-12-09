# Bayan Studio v3 — Final Product Gap Analysis

This document provides an honest, evidence-backed assessment of **Bayan Studio v3** compared against commercial video captioning studios (**Captions AI `com.pixsterstudio.captions`**, **CapCut**, **VEED**, and **Descript**) on target hardware (**HP EliteBook 840 G6 — Intel i5-8265U CPU-only, 16 GB RAM, Intel UHD 620, Windows 11**).

---

## 1. Product Transformation Achieved (v2 -> v3)

Bayan Studio v2 was an audio/transcript utility that only exported `TXT`/`SRT`/`VTT` text files. **Bayan Studio v3** is now a true **Video-First Local AI Captioning, Translation & Video Rendering Studio**:

| Capability Area | Bayan Studio v2 | Bayan Studio v3 (Current, Verified) | Verification Evidence |
|---|---|---|---|
| **Core Deliverable** | Text transcript downloads (`TXT`/`SRT`/`VTT`) | **Finished subtitled MP4 video** (burned-in HarfBuzz ASS + optional soft `mov_text` muxing) | 6 real MP4s validated via `ffprobe` + 4 PNG proof frames visually audited |
| **Video Preview & WYSIWYG Overlay** | Basic HTML5 player, no live subtitle preview | Aspect-true video player with live styled subtitle overlay + active-word karaoke preview | `frontend/src/overlay.ts` + `npm run build` (`exit 0`) |
| **Interactive Timeline** | Clickable text list only | Zoomed horizontal caption track with playhead scrub, click-to-seek, and split/merge/add/delete | `frontend/src/main.ts` + `test_api_workflow.py` (`12/12` pass) |
| **Styling & Platform Presets** | None | **6 curated platform presets** (`YouTube Clean`, `TikTok Karaoke`, `Shorts Pill`, `Documentary Editorial`, `Lecture Bilingual`, `Educational Clarity`) + custom SQLite presets + 18 live style controls | `backend/app/style_presets.py` + TEST 1/5/6 proof frames |
| **Arabic / Urdu RTL Video Burn-In** | None | FFmpeg `libass` + HarfBuzz (`ass=captions.ass:shaping=complex`), connected cursive shaping, LTR numeral bidi, stacked non-overlapping Bilingual mode, balanced 2-line wrap | Visual inspection of `test6_bilingual_arabic_english.png` & `test3_urdu_bilingual.png` |
| **Hardware-Accelerated Export** | None | Intel Quick Sync Video (`h264_qsv`) with automatic `libx264` fallback, real-time progress bar, cancel & retry | `2.41–2.97 s` for 13.75 s 720p; `10.00 s` for 92 s 720p (`~9.2×` RT) |
| **Scholarly Domain Translation** | Raw NLLB-200 only | Built-in scholarly Arabic->English glossary + Hijri `AH` normalizer + user-editable SQLite Glossary UI | `Imam Ibn Taymiyyah`, `Harran`, `661 AH`, `Noble Qur'an` verified in TEST 1 |
| **Strict Offline & Zero Paid APIs** | Verified | Preserved & verified across all 8 real-video acceptance tests | TEST 7 HTTP `400` block + 0 network dependency |

---

## 2. Comparison Against Commercial Benchmark Apps

| Feature | Captions AI (`com.pixsterstudio.captions`) | CapCut / VEED | Bayan Studio v3 (Local) | Honest Gap Assessment |
|---|---|---|---|---|
| **100% Free Local Inference (No Paid Subscriptions / API Keys)** | No (cloud Deepgram/AssemblyAI/GPT + paid subscription) | Mostly cloud-gated for auto-captions & translation | **Yes (100% local & offline-capable)** | **Bayan Studio Advantage** |
| **Arabic Dialect + Urdu RTL + Bilingual Burn-In** | Limited; cloud-only | Available in paid tiers; Arabic shaping can break in web canvas exports | **Yes (native HarfBuzz `libass` + 5 Arabic dialect tags + Bilingual stacked mode)** | **Bayan Studio Advantage** |
| **Scholarly Terminology Glossary** | No | No | **Yes (built-in + SQLite editable)** | **Bayan Studio Advantage** |
| **MP4 Render Speed on Intel UHD 620** | Server-side / mobile | Fast native desktop | **`~9.2×` real-time via `h264_qsv`** | **Parity** |
| **Word-Level Active Karaoke Styling** | Native dynamic templates (bounce/glow/box) | Rich animated templates & transitions | **Implemented (`tiktok_karaoke`, `shorts_pill`, `fade`, `pop`, `karaoke`)** | **Good parity**; fewer animation templates than CapCut's 100+ library |
| **Timeline Drag-Edge Trimming** | Mobile touch drag handles | Direct mouse drag handles on waveform | **Visual timeline scrub + precise numeric start/end timing, split, merge, add, delete, undo/redo** | **Minor UX gap:** visual drag-to-resize bar edges + live audio waveform peaks not yet implemented |
| **AI Transcription Speed on CPU-Only Laptop** | Fast (cloud GPU) | Fast (cloud GPU) | **`~1.3×` real-time** (`92 s` video in `119.5 s` using `large-v3-turbo` on 4C/8T CPU) | **Hardware-bounded trade-off:** local CPU without NVIDIA CUDA is slower than cloud GPUs; `whisper-small` pre-cached for ~2.5× faster drafts |
| **Automatic Multi-Speaker Diarization** | Partial (Deepgram cloud `diarize=true`) | Paid tier | Manual speaker label editing + export support; automated local diarization not bundled | **Intentional exclusion** to avoid PyTorch + gated HuggingFace token weight |
| **B-Roll / AI Eye Contact / Video Cut Editing** | Included in paid mobile suite | Full NLE (CapCut) | Out of scope (focused captioning & translation studio) | **Intentional scope boundary** |

---

## 3. Reference App Emulator Verification Note

During this session, `adb.exe devices -l` reported **`0` attached Android emulators/devices**. In accordance with strict ground-truth rules, no live Android UI trace was fabricated and no unrelated emulator was launched autonomously. All reference findings on `com.pixsterstudio.captions` v3.9.3 remain grounded in the previously completed static REA inspection of the extracted split APKs (`docs/REVERSE_ENGINEERING_REPORT.md` and `docs/SPEECH_PIPELINE_REPORT.md`).

---

## 4. Highest-Value Optional Future Enhancements (Post-v3)

1. **Direct Timeline Drag-Edge Trimming + Peak Waveform Canvas:** Allow dragging left/right edge handles of caption pills over an FFmpeg-extracted PCM peak array (`GET /api/jobs/{id}/waveform`).
2. **Word-Level Cross-Lingual Alignment (`WhisperX` / `SimAlign`):** Optional CPU forced alignment for languages where source-to-target word order differs sharply.
3. **9:16 Vertical Smart-Reframe / Letterbox Mode:** One-click `1080×1920` Shorts/Reels blurred-background reframing for horizontal `16:9` lecture inputs.
4. **Local Apache-2.0 LLM Post-Editor (Optional Toggle):** Connect a local Ollama / `llama.cpp` model (e.g., `Qwen2.5-3B-Instruct`) as an optional scholarly translation polisher on top of NLLB-200 while staying 100% offline.
