# Bayan Studio V7.2 — Apple HIG-Inspired Design Review

**Date:** 2026-12-11  
**Audit Scope:** Full Bayan Studio web & PWA product — Homepage (`/`), 15 public SEO & pricing pages (`/pricing/` etc.), and Web/PWA Studio (`/studio/`) across Dark ("Broadcast Obsidian") and Light ("Archival Studio Paper") themes, Desktop (`1366×768`) and Mobile (`360×800`, `390×844`, `430×932`).  
**Evaluation Basis:** Installed project skill `.agents/skills/apple-design-hig` (from `dickwu/apple-design-skill`, MIT License; see Attribution & Notice below) + quantitative WCAG 2.1 checks via `.agents/skills/apple-design-hig/scripts/contrast.mjs`.

---

## Summary

Bayan Studio's V7.1 redesign established a strong independent **"Editorial Broadcast Studio"** identity (obsidian/ivory/burnished gold, `Instrument Serif` + `Plus Jakarta Sans` + `IBM Plex Mono` + `Noto Naskh Arabic`), clean stage-first Studio layout, and zero-overflow responsive grids. Applying the five Apple HIG review lenses (**Visual Hierarchy & Layout**, **Color & Contrast**, **Typography & Multilingual RTL**, **Motion & Reduced Transparency**, and **Generative AI Transparency & Platform Discipline**) surfaced **2 real Light Mode WCAG AA contrast failures**, missing `prefers-contrast: more` and `prefers-reduced-transparency: reduce` overrides, fixed-width pill overlaps on text-labeled video controls, narrow-phone select truncation (`360px`/`390px`), and non-interruptible toast/drawer transitions. Every Critical and Improvement item below has been resolved in V7.2 without altering Bayan Studio's brand identity or introducing Apple logos, SF Symbols, or Apple-only fonts.

---

## Critical

### 1. Light Mode Muted Text & Gold Accent Failed Strict WCAG AA (`< 4.5:1`)
- **Citation:** `accessibility.md › Vision` (sufficient contrast for legibility across color modes)
- **Measured V7.1 Failures (`contrast.mjs --min 4.5`):**
  - `--ink-light-3` (`#646f82`) on `--ivory-elevated` (`#f3f1ec`) → **FAIL `4.50:1`** (strictly `< 4.500`, `exit 1`).
  - `--gold-light` (`#986d14`) on `--ivory-canvas` (`#faf9f6`) → **FAIL `4.40:1`** (`exit 1`).
- **V7.2 Fix (`frontend/src/design-tokens.css`, `frontend/scripts/generate_seo_pages.mjs`):**
  - Darkened `--ink-light-3` to `#556072` → **PASS `5.63:1`** on `#f3f1ec`, **`6.04:1`** on `#faf9f6`, **`6.36:1`** on `#ffffff`.
  - Darkened `--gold-light` to `#8a610d` → **PASS `4.90:1`** on `#f3f1ec`, **`5.25:1`** on `#faf9f6`, **`5.53:1`** on `#ffffff`.

### 2. Missing System Accessibility Media Overrides (`prefers-contrast` & `prefers-reduced-transparency`)
- **Citation:** `accessibility.md › Vision` (honor Increase Contrast and Reduce Transparency preferences)
- **Finding:** Translucent frosted surfaces (`backdrop-filter`) and subtle `0.09–0.10` hairline borders lacked OS accessibility fallbacks.
- **V7.2 Fix (`frontend/src/design-tokens.css`, `frontend/scripts/generate_seo_pages.mjs`):**
  - Added `@media (prefers-contrast: more)` strengthening border opacity (`0.34–0.56`) and muted ink legibility in both themes.
  - Added `@media (prefers-reduced-transparency: reduce)` disabling `backdrop-filter` and restoring solid opaque `--bg-surface` / `#080a0f` surfaces.

### 3. Fixed Circular Button Widths Caused Text Overlap on Homepage Controls
- **Citation:** `accessibility.md › Vision` & `right-to-left.md › Controls` (controls must accommodate label text cleanly without clipping or collision)
- **Finding (Caught in V7.2 Preview QA):** `.stage-play-btn` (`width: 32px`) and `.reel-ctrl-btn` (`width: 30px`) held dynamic text labels (`"Pause"`, `"Muted"`), colliding with the `'00:00'` cue pill and `.reel-badge` on narrower viewports.
- **V7.2 Fix (`frontend/src/landing.css`):** Upgraded both to flexible pills (`min-width` + horizontal padding + `border-radius: var(--radius-pill)` + `white-space: nowrap`) and added `max-width: calc(100% - 120px)` ellipsis guard on `.reel-badge`.

---

## Improvements

### 1. Narrow-Phone Select Truncation (`360px` & `390px`)
- **Citation:** `accessibility.md › Vision` (keep labels and control values readable without truncation on compact screens)
- **Finding (Caught in V7.2 Preview QA):** Two-column `.options-2col` clipped `'Spoken Language / Dial...'` and `'YouTube Clean (YouTu...'` on `360px` and `390px` mobile screens.
- **V7.2 Fix (`frontend/src/styles.css`):** Stacked `.options-2col` to `1fr` at `@media (max-width: 420px)` with full wrapping labels while keeping compact 2-column layout at `421px–600px`.

### 2. Generative AI Review Cue & Honest Routing Boundary
- **Citation:** `generative-ai.md › Transparency` & `generative-ai.md › Outputs` (help people review and edit AI-generated output; be clear about how data is processed)
- **Finding:** Studio showed active AI providers, but the Caption Editor lacked an explicit inline reminder to verify AI transcripts/translations before burning them into video.
- **V7.2 Fix (`frontend/studio/index.html`, `frontend/src/styles.css`):** Added a calm, unobtrusive `.ai-review-hint` cue inside the Caption Editor workspace and maintained honest privacy separation (local video rendering vs. opt-in Cloud AI audio routing).

### 3. Multilingual Arabic/RTL Optical Sizing & Bi-Directional Isolation
- **Citation:** `right-to-left.md › Text alignment` & `right-to-left.md › Numbers and characters` (respect script proportions and prevent mixed-direction character inversion)
- **V7.2 Fix (`frontend/src/design-tokens.css`, `frontend/src/styles.css`):** Added optical RTL sizing (`1.08em`, `line-height: 1.65`) for Arabic/Urdu/Persian script parity alongside Latin UI copy, plus `unicode-bidi: plaintext` on project titles, filenames, and captions, and `font-variant-numeric: tabular-nums` on timestamps and quota counters.

### 4. Purposeful Motion & Gentler Reduced-Motion Fallbacks
- **Citation:** `motion.md › Best practices`, `motion.md › Providing feedback`, `motion.md › Leveraging platform capabilities` (keep motion brief, meaningful, and replace spatial movement under Reduce Motion)
- **V7.2 Fix:** Replaced non-composited `box-shadow` transitions, migrated `#toast` and `#sidebar-backdrop` to interruptible `data-visible` transitions, added 1:1 swipe-to-dismiss mobile drawer physics, gated hover lifts behind `(hover: hover) and (pointer: fine)`, disabled `pointer-events` on closing `.studio-sidebar:not(.open)`, and replaced spatial animations with `120ms` opacity fades under `prefers-reduced-motion: reduce`.

---

## Craft Notes

- **Browser Chrome Harmony:** `frontend/src/theme.ts` now updates `<meta name="theme-color">` (`#080A0F` dark / `#FAF9F6` light) on every theme change, and `index.html`, `studio/index.html`, and all 15 generated SEO pages declare dual `prefers-color-scheme` theme-color tags to eliminate flash on load.
- **Touch Floor & Ergonomics:** Coarse-pointer targets enforce `min-block-size: 44px`, `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`, `user-select: none` on UI controls, and `font-size: max(16px, 1rem)` on inputs to prevent mobile browser auto-zoom.
- **Viewport Stability:** Marketing hero switched from `dvh` to `svh` (`min(92svh, 860px)`) to stop mobile URL-bar jump; Studio viewport declares `interactive-widget=resizes-content` + `overscroll-behavior: none/contain`.

---

## Measured WCAG 2.1 Contrast Verification (`contrast.mjs`)

All 26 active Light & Dark token pairs measured with `node .agents/skills/apple-design-hig/scripts/contrast.mjs --fg <fg> --bg <bg> --min 4.5`:

| Pair | Foreground | Background | V7.1 Ratio | V7.2 Ratio | Result |
|---|---|---|---:|---:|---|
| Light `ink-1` / canvas | `#11141a` | `#faf9f6` | `17.51:1` | `17.51:1` | OK |
| Light `ink-1` / surface | `#11141a` | `#ffffff` | `18.44:1` | `18.44:1` | OK |
| Light `ink-1` / elevated | `#11141a` | `#f3f1ec` | `16.34:1` | `16.34:1` | OK |
| Light `ink-2` / canvas | `#495264` | `#faf9f6` | `7.46:1` | `7.46:1` | OK |
| Light `ink-2` / elevated | `#495264` | `#f3f1ec` | `6.96:1` | `6.96:1` | OK |
| Light `ink-3` / elevated | `#646f82` → `#556072` | `#f3f1ec` | **FAIL `4.50:1`** | **`5.63:1`** | **FIXED (OK)** |
| Light `ink-3` / canvas | `#556072` | `#faf9f6` | — | `6.04:1` | OK |
| Light `ink-3` / surface | `#556072` | `#ffffff` | — | `6.36:1` | OK |
| Light `gold` / canvas | `#986d14` → `#8a610d` | `#faf9f6` | **FAIL `4.40:1`** | **`5.25:1`** | **FIXED (OK)** |
| Light `gold` / surface | `#8a610d` | `#ffffff` | — | `5.53:1` | OK |
| Light `gold` / elevated | `#8a610d` | `#f3f1ec` | — | `4.90:1` | OK |
| Light semantic (`ok` / `warn` / `danger`) / canvas | `#137953` / `#9a5b06` / `#b91c1c` | `#faf9f6` | — | `5.13` / `5.15` / `6.15:1` | OK |
| Dark `ink-1` / canvas & elevated | `#f5f6f8` | `#080a0f` / `#161b26` | `18.31` / `15.93:1` | `18.31` / `15.93:1` | OK |
| Dark `ink-2` / canvas & elevated | `#b4bdce` | `#080a0f` / `#161b26` | `10.48` / `9.12:1` | `10.48` / `9.12:1` | OK |
| Dark `ink-3` / canvas, surface, elevated | `#8590a6` | `#080a0f` / `#10131b` / `#161b26` | `6.16` / `5.78` / `5.36:1` | `6.16` / `5.78` / `5.36:1` | OK |
| Dark `gold` / canvas & elevated | `#e3be62` | `#080a0f` / `#161b26` | `11.13` / `9.69:1` | `11.13` / `9.69:1` | OK |
| Dark semantic (`ok` / `warn` / `danger`) / canvas | `#34d399` / `#fbbf24` / `#f87171` | `#080a0f` | — | `10.30` / `11.86` / `7.16:1` | OK |

---

## What Works

- **Distinct Brand Identity:** Obsidian/ivory/gold palette and editorial serif display headlines preserve Bayan Studio's unmistakable identity with zero Apple mimicry.
- **Stage-First Creative Layout:** The video canvas, bilingual subtitle tracks, and inspector maintain calm visual priority without competing chrome.
- **Consistent Cross-Page Navigation:** Shared floating header, dark/light theme synchronization, and `/pricing/` 4-column card hierarchy unify all 16 public pages and `/studio/`.
- **Zero-Cost Honest Product Architecture:** Privacy boundaries (local video + opt-in Cloud AI audio), free-tier limits, and consent gates for Gemini/OpenRouter remain transparent.

---

## Platform Notes

- **Web & PWA (Verified in Desktop + Emulated Mobile Viewports):** Desktop `1366×768` and mobile `360×800`, `390×844`, `430×932` verified in headless Chromium via Vite preview and live Cloudflare Pages checks.
- **Native Android & Windows (`v6.2.0` Preserved):** Existing native installers/APKs remain untouched and preserved on GitHub Release `v6.2.0`; real touch/IME/Media3 verification on the physical Samsung Galaxy A24 (4 GB RAM) remains an explicit owner hardware test item.

---

## Attribution & Licensing Compliance

- Installed skill `.agents/skills/apple-design-hig` is sourced from `https://github.com/dickwu/apple-design-skill` (MIT License) and respects its `NOTICE.md`: Apple Human Interface Guidelines concepts are referenced independently in Bayan Studio's own words with no verbatim reproduction (`<15`-word reference summaries only), no Apple logos or trademarks, no SF Symbols, and no Apple-only licensed fonts (Bayan Studio uses open fonts: `Instrument Serif`, `Plus Jakarta Sans`, `IBM Plex Mono`, `Noto Naskh Arabic`, `Noto Sans Bengali`).
- Installed motion/interaction skills in `.agents/skills/` (`apple-design`, `animate`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `choreograph`, `animation-performance`, `gestures`, `mobile-native`, `break-ui`, `fix-layout-shift`, `interrupt-ui`, `learn-taste`) are sourced from `https://github.com/emilkowalski/skills`.
