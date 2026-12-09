# Bayan Studio v4 — Distributed On-Device AI Architecture

Bayan Studio v4 eliminates central AI servers completely so the application can serve unlimited global users at **\$0/month** with **zero paid APIs** and **zero video uploads**.

---

## 1. Dual-Runtime Hybrid Design

Bayan Studio runs the same TypeScript codebase across all four distributions using a unified runtime router (`frontend/src/api.ts`):

| Runtime Mode | Where It Activates | Speech Recognition (ASR) | Neural Translation (MT) | Video Subtitle Burn-In | Persistence |
|---|---|---|---|---|---|
| **On-Device Browser AI (`browser`) — Public Default** | Public Website (`*.pages.dev`), Installable PWA, Android APK (Capacitor), Standalone Windows Desktop | `@huggingface/transformers` v3 (`onnxruntime-web`) in dedicated ES Module Web Worker (`WebGPU` + automatic `WASM` fallback) | `Xenova/opus-mt-ar-en` (fast Arabic->English) or `Xenova/nllb-200-distilled-600M` (200 languages & Arabic dialects) + Bayan Scholarly Glossary | Hardware-accelerated **WebCodecs `VideoEncoder` (H.264) + `AudioEncoder` (AAC) + HTML5 Canvas native HarfBuzz RTL shaping + `mp4-muxer`** (MediaRecorder fallback) | **IndexedDB** (`bayan_studio_v4_db`) + **Cache API** (`transformers-cache`) |
| **Local Native Turbo Engine (`local_server`) — Optional** | Windows Desktop App (auto-detected silent sidecar) or local developer server (`http://127.0.0.1:8000`) | `faster-whisper` (`CTranslate2 int8` CPU, `large-v3-turbo` / `medium` / `small`) | `NLLB-200 Distilled 600M` (`CTranslate2 int8`) + Bayan Scholarly Glossary | Native **FFmpeg 9.1 `libass` HarfBuzz (`ass=captions.ass:shaping=complex`) + Intel Quick Sync `h264_qsv`** (`~9.2×` real-time) | Local SQLite (`bayan_studio.sqlite3`) + local `exports/` folder |

> **Zero Localhost Dependency Guarantee:** On any HTTPS public domain, PWA, or Android WebView, `initRuntimeMode()` **never** probes `127.0.0.1` or `localhost`. It boots directly into **On-Device Browser AI Mode**.

---

## 2. Real Measured Browser ONNX Benchmarks

Benchmarked directly on our real `11.88 s` Arabic MSA HD video fixture (`test1_arabic_msa_720p.mp4`) using `@huggingface/transformers` v3 ONNX quantized models on an HP EliteBook 840 G6 (Intel i5-8265U 4C/8T CPU-only, 16 GB RAM):

| Model ID | Quantization (`dtype`) | Verified Download Size | Measured Load Time (1st Run) | Measured Inference Time (`11.88 s` Arabic) | Peak Process RSS | Measured Output Quality |
|---|---|---:|---:|---:|---:|---|
| `onnx-community/whisper-tiny` | `encoder: q8`, `decoder_merged: q8` | **`41.6 MB`** | `2.39 s` | **`3.71 s`** (`3.2×` RT) | `521 MB` | Draft only; garbles classical proper nouns (`ابن تيمية` -> `وإنوطينية`, `661` -> `1710`). Labeled honestly for weak 4 GB phones. |
| `onnx-community/whisper-small` | `encoder: q8`, `decoder_merged: q8` | **`240.2 MB`** | `73.06 s` *(cold download)* | **`10.37 s`** (`1.15×` RT) | `1,162 MB` | Clean Arabic MSA (`ولد الإمام ابن تينية في مدينة حران عام 61 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم`). |
| `onnx-community/whisper-large-v3-turbo` | `q4f16` (WebGPU) / `q4` (WASM) | **`~540 MB`** *(WebGPU)* / `~724 MB` *(WASM)* | WebGPU recommended | Fast on WebGPU; slower on CPU WASM | `~2,300 MB` | Highest Arabic MSA, dialect, Urdu, and Bengali accuracy; gated to **High Accuracy Mode** with explicit `shader-f16` detection. |
| `Xenova/opus-mt-ar-en` | `q8` (`*_quantized.onnx`) | **`112.2 MB`** | `33.24 s` *(cold download)* | **`2.13 s`** | `603 MB` | Fast Arabic->English; combined with Bayan Scholarly Glossary (`frontend/src/engine/glossary.ts`), normalizes `Imam Ibn Taymiyyah`, `Harran`, `AH`, and `the Noble Qur'an`. |
| `Xenova/nllb-200-distilled-600M` | `q8` (`*_quantized.onnx`) | **`869.7 MB`** | `261.62 s` *(cold download)* | **`15.72 s`** | **`2,899 MB`** | Supports 200 languages + 5 Arabic dialects (`arb_Arab`, `arz_Arab`, `ars_Arab`, `apc_Arab`, `ary_Arab`, `urd_Arab`, `ben_Beng`, `pes_Arab`). Automatically evicts Whisper from RAM before loading to prevent OOM. |

---

## 3. Device-Aware Performance Tiers

Bayan Studio inspects `navigator.gpu`, `adapter.features.has("shader-f16")`, `navigator.deviceMemory`, `navigator.hardwareConcurrency`, `VideoEncoder`, and `caches` on startup and recommends the safest tier:

1. **Lightweight Mode (~154 MB total download, `< 1 GB` peak RAM):**
   - `whisper-tiny` (`q8`) + `opus-mt-ar-en` (`q8`). Designed for entry-level 3–4 GB Android phones and quick drafts.
2. **Balanced Mode (~352 MB Arabic->English, `< 1.3 GB` peak RAM — Default):**
   - `whisper-small` (`q8`) + `opus-mt-ar-en` (`q8`) for Arabic->English, automatically switching to `nllb-200-distilled-600M` (`870 MB`) whenever non-Arabic sources (Urdu, Persian, Bengali, Turkish) or non-English targets are chosen.
3. **High Accuracy Mode (~1.4 GB total, `8+ GB` RAM / WebGPU):**
   - `whisper-large-v3-turbo` (`q4f16` when `shader-f16` is confirmed, else `q4`) + `nllb-200-distilled-600M` (`q8`).

---

## 4. Why Client-Side MP4 Export Uses WebCodecs + Canvas + `mp4-muxer` Instead of `ffmpeg.wasm`

Official `ffmpeg.wasm` (`@ffmpeg/core`) excludes `libass` and `libfreetype` by default to keep WASM size down, lacks system Arabic/Urdu fonts, and forces slow software `libx264` CPU encoding inside a 32-bit WASM heap.

Instead, `frontend/src/engine/videoBurnIn.ts` uses:
- **Native OS/Browser HarfBuzz Shaping on `<canvas>` (`ctx.direction = "rtl"`):** Renders connected Arabic & Urdu cursive glyphs, bidirectional numerals (`661`), stacked non-overlapping Bilingual rows, balanced 2-line wraps, translucent boxes, outlines, shadows, and golden active-word TikTok Karaoke scaling with zero extra font downloads.
- **Hardware-Accelerated WebCodecs (`VideoEncoder` H.264 + `AudioEncoder` AAC) + `mp4-muxer` (`~18 KB`):** Produces portable, spec-compliant `.mp4` files playable on Android Gallery, iOS, Windows, WhatsApp, YouTube, and TikTok.
- **Graceful Fallback:** Automatically falls back to `canvas.captureStream()` + `MediaRecorder` if `VideoEncoder` is unavailable on an older browser or WebView.

---

## 5. Cloudflare Pages 25 MiB Asset Compliance

`onnxruntime-web`'s bundled `ort-wasm-simd-threaded.asyncify.wasm` is `25.62 MiB`, which exceeds Cloudflare Pages Free's hard `25 MiB` per-file cap. Bayan Studio's Vite build drops oversized `.wasm` binaries from `dist/` (keeping the entire static web app at **`~812 KB`**) and configures `@huggingface/transformers` with `env.useWasmCache = true` pointing to verified jsDelivr CDN (`onnxruntime-web`), which caches the WASM binary automatically inside `transformers-cache` on first AI run for permanent offline use.
