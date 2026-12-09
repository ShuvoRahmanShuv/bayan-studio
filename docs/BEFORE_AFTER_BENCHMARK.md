# Bayan Studio v4 vs v5 — Before & After Benchmark Report

All figures below were measured directly on the production build (`tsc --noEmit && vite build`), local static preview (`127.0.0.1:4173`), local FastAPI test suite (`pytest`), and live Cloudflare Pages deployment (`https://bayan-studio.pages.dev/`) on December 9, 2026 (HP EliteBook 840 G6, Intel Core i5-8265U, 16 GB RAM, Intel UHD 620, Windows 11).

---

## 1. Bundle Size & Payload Comparison (BEFORE v4 vs AFTER v5)

| Metric | Bayan Studio v4 (BEFORE) | Bayan Studio v5 (AFTER) | Delta |
|---|---:|---:|---:|
| **Homepage `/` JavaScript (raw)** | `156.07 kB` | **`11.08 kB`** (`main` `7.69 kB` + `theme` `3.39 kB`) | **−92.9%** |
| **Homepage `/` JavaScript (gzip)** | `45.79 kB` | **`4.73 kB`** (`3.25 kB` + `1.48 kB`) | **−89.7%** |
| **Homepage `/` CSS (raw / gzip)** | `23.14 kB` / `5.03 kB` | `23.64 kB` / `5.28 kB` | `+0.50 kB` (marketing design system) |
| **Homepage `/` HTML (raw / gzip)** | `36.07 kB` (entire Studio DOM) | `35.89 kB` / `8.60 kB` (commercial SaaS landing) | Cleanly separated |
| **Studio `/studio/` Initial JS (raw)** | `156.07 kB` (monolith) | **`127.46 kB`** (`studio` `124.07 kB` + `theme` `3.39 kB`) | **−18.3%** |
| **Studio `/studio/` Initial JS (gzip)** | `45.79 kB` | **`35.56 kB`** (`34.08 kB` + `1.48 kB`) | **−22.3%** |
| **Lazy MP4 Burn-In Chunk (`videoBurnIn`)** | Bundled eagerly on `/` | **`42.00 kB`** (`13.70 kB` gzip, loaded only on export) | Deferred on demand |
| **AI Worker Bundle (`aiWorker`)** | `550.48 kB` | `563.64 kB` (`550.43 KB` disk, worker-only) | Loaded only in Worker |
| **Largest Static File (`dist/`)** | `550.48 KB` (`< 25 MiB` CF cap) | `550.43 KB` (`< 25 MiB` CF cap) | Zero oversized WASM |

---

## 2. Live Page Load & First-Run Startup Comparison

| Metric | Bayan Studio v4 (BEFORE) | Bayan Studio v5 (AFTER) | Source / Verification |
|---|---|---|---|
| **Live Public `/` DOMContentLoaded** | Monolithic Studio boot + IndexedDB + capabilities check | **`248–277 ms`** (`load`: `408–413 ms`) | Live `https://bayan-studio.pages.dev/` |
| **Studio `/studio/` DOMContentLoaded** | Coupled to `/` | **`279 ms`** (`load`: `444 ms`) | Static preview `127.0.0.1:4173/studio/` |
| **Desktop Default First-Run Download** | `~1,410 MB` (auto-selected `high_accuracy`) | **`~352 MB`** (`balanced`: Whisper Small + Opus-MT) | **−75.0%** first-run download weight |
| **Low-RAM Phone (`<= 4 GB`) Default** | `~154 MB` (`lightweight`) | `~154 MB` (`lightweight`) | Preserved |
| **Public Website Localhost Dependencies** | `0` | **`0`** (`0` localhost requests verified across 50 requests) | Live `https://bayan-studio.pages.dev/` |
| **Console / Page Errors (Live Public)** | — | **`0` console errors, `0` page errors, `0` HTTP >= 400** | Live `https://bayan-studio.pages.dev/` |

---

## 3. End-to-End On-Device AI & Video Export Verification (`arabic_msa_history.mp4`)

Measured on Bayan Studio v5 pure static build (zero local backend) using `arabic_msa_history.mp4` (`320×180 @ 24 fps`, `15.67 s`, Arabic MSA speech) with `Balanced` mode (`Whisper Small` + `Opus-MT Ar→En`) and Bilingual caption output:

| Stage | Observed Engine / Hardware | Measured Time / Output |
|---|---|---|
| **Audio Extraction (16 kHz Mono PCM)** | Browser Web Audio API (`OfflineAudioContext`) | **< 0.8 s** (submit click → editor opened in `793 ms`) |
| **Cold Model Cache + Transcription + Translation** | On-Device WebGPU (`Whisper Small`) + WASM (`Opus-MT Ar→En`) + Scholarly Glossary | **~120 s** cold first-time download (`~352 MB` cached persistently); **2 timed Arabic/English cues** (`11.3 CPS` & `15.8 CPS`) |
| **Glossary Accuracy Check** | `applyScholarlyGlossary()` | Correctly normalized `ابن تينية` → **`Imam Ibn Taymiyyah`**, `حران` → **`Harran`**, `61 للهجرة` → **`61 AH`**, `القرآن الكريم` → **`the Noble Qur'an`** |
| **Burned-In Subtitled MP4 Export** | On-Device WebCodecs (`webcodecs_avc1.640028+aac`) + HarfBuzz Canvas RTL | **`~3–5 s`**, output `arabic_test_clip_bilingual_original.mp4` (**`482.4 KB`**, `COMPLETED`) |
| **Backend Local Turbo Engine Tests (`pytest`)** | Python 3.12 + FFmpeg 9.1 + `libass` | **`12/12 PASSED` in `9.38 s`** (`exit 0`) |

---

## 4. Responsive Zero-Overflow Audit (Live `https://bayan-studio.pages.dev/`)

After unifying global `box-sizing: border-box` and fixing grid track sizing (`minmax(0, ...)`), every required viewport verified `0px` horizontal overflow:

| Viewport | `/` (`https://bayan-studio.pages.dev/`) | `/studio/` (`https://bayan-studio.pages.dev/studio/`) |
|---|---|---|
| `1920 × 1080` (Desktop XL) | `scrolledX = 0px` — **PASS** | — |
| `1440 × 900` (Desktop) | `scrolledX = 0px` — **PASS** | `scrolledX = 0px`, desktop close `×` hidden — **PASS** |
| `1366 × 768` (Laptop) | `scrolledX = 0px` — **PASS** | `scrolledX = 0px` — **PASS** |
| `768 × 1024` (Tablet) | `scrolledX = 0px` — **PASS** | `scrolledX = 0px` — **PASS** |
| `390 × 844` (Mobile) | `scrolledX = 0px`, `<dialog>` drawer verified — **PASS** | `scrolledX = 0px`, sidebar drawer verified — **PASS** |
| `360 × 800` (Compact Mobile) | `scrolledX = 0px` — **PASS** | `scrolledX = 0px` — **PASS** |
