# Bayan Studio v8.2.0 — Full-Journey Motion & Visual QA Report

**Date:** 2026-12-16  
**Branch:** `feat/v8.2-full-motion-experience` (non-production candidate)  
**Preview URL:** `https://v8-2-preview.bayan-studio.pages.dev/` (latest immutable preview `https://97f54eeb.bayan-studio.pages.dev`)  
**Production Status:** Untouched (`https://bayan-studio.pages.dev/` remains live on `v8.1.1` pending explicit owner `YES` approval)

---

## 1. Automated 6-Profile Playwright Verification Matrix

All checks executed against the live non-production preview (`https://v8-2-preview.bayan-studio.pages.dev/`) using headless Google Chrome (`playwright-core`).

| Profile | Viewport | Console / Page Errors | Horizontal Overflow (Top / Bottom) | 5-Stage Pen Draw & Step 2 (`transcribe`) | Screening Room & Monitor Wipe | RTL/LTR Script Stage (`ar`, `en→bn`) | Privacy SVG (`cloud` ↔ `offline`) | Pricing Annual Roll & FAQ WAAPI | Closing Flourish & Footer `v8.2` |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Desktop Wide | `1440×900` | `0 / 0` | `0 px / 0 px` | PASS (`true` / `transcribe`) | PASS | PASS | PASS | PASS | PASS |
| Desktop Laptop | `1366×768` | `0 / 0` | `0 px / 0 px` | PASS (`true` / `transcribe`) | PASS | PASS | PASS | PASS | PASS |
| Mobile Compact | `360×800` | `0 / 0` | `0 px / 0 px` | PASS (`true` / `transcribe`) | PASS | PASS | PASS | PASS | PASS |
| Mobile Standard | `390×844` | `0 / 0` | `0 px / 0 px` | PASS (`true` / `transcribe`) | PASS | PASS | PASS | PASS | PASS |
| Mobile Large | `430×932` | `0 / 0` | `0 px / 0 px` | PASS (`true` / `transcribe`) | PASS | PASS | PASS | PASS | PASS |
| Reduced Motion | `1440×900` (`reduce`) | `0 / 0` | `0 px / 0 px` | PASS (instant complete) | PASS | PASS | PASS | PASS | PASS |

---

## 2. Visual Audit Findings & Refinements Made Before Final Pass

During the first visual QA pass across all 13 screenshots, four real visual/layout defects were identified and fixed before redeploying `v8-2-preview` and re-recording both MP4 walkthroughs:

1. **Initial Mobile Horizontal Overhang (`4–5px` before scroll):** Off-screen horizontal reveal transforms (`[data-reveal="slide-end"]`, `[data-reveal="split-right"]`, `.specimen-row[data-dir="rtl"]`) and `white-space: nowrap` on `#privacy-flow-status` caused `4–5px` initial `documentElement.scrollWidth` overhang on `360px`–`430px` viewports. Fixed by scoping `overflow-x: clip` across `html`, `main`, and section wrappers and allowing `.privacy-flow-head .status-tag` to wrap cleanly inside narrow cards. Re-verified at **`0 px` top and bottom across all 6 profiles**.
2. **Privacy SVG Signal Line Routing & Offline Disconnect:** The initial `Source Video → Local Hardware MP4 Burn-In` path crossed over the `Local Weights` box and left 2px round-cap red dots when offline mode retracted outbound cloud paths. Rerouted the emerald local channel cleanly between boxes (`M 162 98 L 180 98 L 180 154 L 198 154`), added the `Local Weights → Burn-In` connector (`M 162 170 L 198 170`), and faded retracted cloud strokes to `opacity: 0` in offline mode. Verified visually in both Warm Archival Linen (light) and Warm Carbon (dark) themes.
3. **Desktop 3-Line Masked Hero Title Balance:** Widened `.hero-title` to `max-width: 19ch` (`clamp(40px, 4.3vw, 62px)`) so `"Subtitle Arabic"` / `"and world video"` / `"right on your device"` sits on three exact balanced masked lines without orphan-wrapping `"device"`.
4. **Opening Sequence Cadence:** Tightened hero stagger delays (`40ms`, `180ms`, `240ms`, `300ms`, line step `55ms`) so the complete opening sequence (including `.signal-strip` particle waveform) settles crisply within ~760ms without delaying interaction.

---

## 3. Recorded Evidence Artifacts

- **Desktop `1440×900` Full-Journey MP4 (`307 frames`, `yuv420p`, `25.58s` at 12 fps):** `v82_qa_evidence/v82_desktop_1440_full_journey.mp4`
- **Mobile `390×844` Full-Journey MP4 (`307 frames`, `yuv420p`, `25.58s` at 12 fps):** `v82_qa_evidence/v82_mobile_390_full_journey.mp4`
- **15 Section & Theme Screenshots (`01`–`15`):** Opening hero (light & dark), preserved 5-stage pen line mid-stroke & Step 2 active (desktop + mobile), screening room & caption monitor, interactive RTL/LTR script stage, animated SVG privacy boundary schematic (Cloud ZDR dark + Offline light + mobile), annual billing roll & expanded FAQ, closing CTA flourish & footer, `360px` zero-overflow header, and `prefers-reduced-motion: reduce`.
- **Full JSON Audit Log:** `v82_qa_evidence/v82_full_journey_report.json`

---

## 4. Performance & Bundle Budget

- **Zero New Dependencies:** Pure CSS, SVG `pathLength="1"`, WAAPI (`Element.animate`), Canvas 2D, `IntersectionObserver`, and `ResizeObserver`.
- **Frontend Production Bundle (`npm run build`, exit 0):** `main.js` **24.35 kB** (`8.92 kB` gzip), `main.css` **60.45 kB** (`11.27 kB` gzip).
- **Scroll Safety:** Zero scroll hijacking; passive scroll listeners throttled via `requestAnimationFrame`; one-shot `IntersectionObserver` (`unobserve()` after entry); GPU-composited `transform`, `opacity`, and `clip-path` animations only.
