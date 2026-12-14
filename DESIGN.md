# Bayan Studio — Design System & Taste (`DESIGN.md`)

**Version:** `V8.0` ("Cinema Subtitle Lab" — Unslop Editorial + Apple HIG Rigor + Coordinated Signature Motion)  
**Scope:** Homepage (`/`), all 15 public SEO & pricing pages (`/pricing/`, `/arabic-video-subtitles/`, etc.), Web/PWA Studio (`/studio/`), Android App (`v8.0.0`), and Windows Desktop App (`v8.0.0`).  
**Methodologies Applied:** [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (`@heydamir`, CC BY 4.0), [apple-design-skill](https://github.com/dickwu/apple-design-skill) (MIT), [emilkowalski/skills](https://github.com/emilkowalski/skills), [reanimate](https://github.com/NiazMorshed2007/reanimate), and [motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing).

---

## 1. Five-Line Unslop Direction

- **Product:** A multilingual video captioning and translation studio that turns Arabic, Bengali, Urdu, Persian, and world-language speech into synchronized, styled, burned-in MP4 videos directly from the browser, Android, or Windows.
- **Character:** Editorial, exact, tactile.
- **World:** A 35mm post-production cutting room paired with an archival bilingual scriptorium — warm carbon film stock (`#12110F` / `#161513` / `#1C1A18`), warm archival linen paper (`#F7F4EE` / `#FDFBF7` / `#EFE9DF`), and one unmistakable accent: **Cinema Cue Vermilion** (`#EC6A45` dark / `#B5381A` light).
- **Moments:** (1) Hero Signal-to-Subtitle Cinema Stage (Particle Waveform Assembly + Liquid Cursor Reveal + 3D Product Flip into Live Multi-Track Timeline); (2) Warm Archival Linen Color-Flood Editorial Chapter with SVG Brushstroke Reveal, Agentic Pipeline Visualizer, and Multilingual Script Specimen Ledger; (3) Screening Room with Film-Grain Optical Dissolve and uniform 5-reel filmstrip.
- **Signature:** A **2px Vermilion Cinema Cue Playhead** (`#EC6A45` / `#B5381A`) used consistently on the active rail indicator, active subtitle cue, live pipeline beam, and NLE timeline playhead — and nowhere else.

---

## 2. Verified V8.0 Color System (`32 / 32` Pairs Passed `contrast.mjs >= 4.5:1`)

### Dark Mode — "Warm Carbon Film Stock"
| Token | Value | Contrast (on Canvas `#161513` / Raised `#262421`) | Role |
|---|---|---|---|
| `--bg-deep` (`--carbon-deep`) | `#12110f` | — | Sidebar rail, Screening Room floor, cinema wells |
| `--bg-canvas` (`--carbon-canvas`) | `#161513` | — | Page matte & `<meta name="theme-color">` |
| `--bg-surface` (`--carbon-surface`) | `#1c1a18` | — | Primary cards, panels, dialogs |
| `--bg-elevated` (`--carbon-elevated`) | `#262421` | — | Raised inputs, active nav rows, inset wells |
| `--text-primary` (`--ink-dark-1`) | `#efe9de` | `15.10:1` / `12.81:1` | Headlines, body, primary off-white dark CTA fill |
| `--text-secondary` (`--ink-dark-2`) | `#b5aea2` | `8.29:1` / `7.03:1` | Supporting copy, descriptions |
| `--text-muted` (`--ink-dark-3`) | `#948d82` | `5.55:1` / `4.71:1` | Mono metadata, timestamps, labels |
| `--accent` (`--vermilion-dark`) | `#ec6a45` | `5.83:1` / `4.95:1` | Cue playhead, active selection highlight, brushstroke |
| `--ok` / `--warn` / `--danger` | `#4cc38a` / `#e5a93c` / `#ef6b6b` | `8.24:1` / `8.75:1` / `6.07:1` | Semantic status only |

### Light Mode — "Warm Archival Linen"
| Token | Value | Contrast (on Canvas `#f7f4ee` / Raised `#efe9df`) | Role |
|---|---|---|---|
| `--bg-canvas` (`--linen-canvas`) | `#f7f4ee` | — | Warm archival page paper & `<meta name="theme-color">` |
| `--bg-surface` (`--linen-surface`) | `#fdfbf7` | — | Primary cards, modals, inspector surfaces |
| `--bg-elevated` (`--linen-elevated`) | `#efe9df` | — | Secondary wells, raised rows |
| `--text-primary` (`--ink-light-1`) | `#1f1b16` | `15.60:1` / `14.18:1` | Headlines, body, primary CTA fill (`#fdfbf7` ink = `16.56:1`) |
| `--text-secondary` (`--ink-light-2`) | `#564e44` | `7.45:1` / `6.77:1` | Supporting copy |
| `--text-muted` (`--ink-light-3`) | `#635a4f` | `6.16:1` / `5.60:1` | Mono metadata, timestamps |
| `--accent` (`--vermilion-light`) | `#b5381a` | `5.40:1` / `4.91:1` | Cue playhead, rubrication brushstroke, active border |
| `--ok` / `--warn` / `--danger` | `#157a49` / `#925505` / `#b82424` | `4.89:1` / `5.43:1` / `5.77:1` | Semantic status only |

---

## 3. Typography, Spacing, Radii & RTL Rules

- **100% SIL OFL Fonts:** `Newsreader` (display headlines only, weights `400`–`500`, zero italics), `Instrument Sans` (UI & body, sentence case everywhere, weights `400`–`500`, rare `600`), `IBM Plex Mono` (tabular-nums timecodes, badges, shortcuts), `IBM Plex Sans Arabic` + `Amiri` / `Noto Naskh Arabic` (RTL), `Noto Sans Bengali`.
- **RTL Rules (Unslop `rtl.md`):** Zero `letter-spacing` on Arabic/Urdu/Persian (`letter-spacing: 0 !important`), zero fake italic, `line-height: 1.65`, `unicode-bidi: isolate` / `plaintext` on mixed strings, logical inline properties.
- **4px Scale & Nested Radii:** Every spacing value sits on the `4px` grid (`4, 8, 12, 16, 20, 24, 32, 48, 64, 80`). Radii: `4px` tags/keycaps, `8px` buttons/inputs/rows, `12px` cards, `16px` stages/dialogs.
- **Icons:** Zero emojis anywhere in UI chrome. Unified `16px` / `1.5px` stroke inline SVGs aligned in fixed columns.
- **CSS Cascade Guardrail:** Always preserve `[hidden] { display: none !important; }` and `.visually-hidden` inside `@layer reset` so `@layer components` `display: flex/grid` never overrides HTML `hidden` state.

---

## 4. Signature Motion & Platform Discipline

- **Marketing (`/`) vs. Studio (`/studio/`):** Marketing carries the coordinated 10-effect signature motion suite (`frontend/src/signature-motion.ts`: Particle Assembly, Liquid Cursor Reveal, 3D Product Flip, Agentic Pipeline Beam, Warm Linen Color-Flood, SVG Brushstroke Reveal, 3D Scroll Flythrough, Film-Grain Dissolve, Object Click Momentum, Desktop Hyperspace Launch). Studio stays calm, crisp, and zero-latency on high-frequency caption/timeline editing, retaining Object Click Momentum, 1:1 PointerEvent mobile drawer physics, and interruptible `data-visible` toasts/backdrops.
- **Reduced Motion & Mobile Fallbacks:** All Canvas/3D/Hyperspace effects automatically bypass under `@media (prefers-reduced-motion: reduce)` and degrade cleanly on touch phones.
- **Permanent Cross-Platform Rule:** Every user-facing release uses `scripts/build-release-candidates.ps1` to enforce identical semantic versions across Web (`frontend/package.json`), Android (`mobile/package.json`, `mobile/android/app/build.gradle`), and Windows (`desktop/package.json`).
