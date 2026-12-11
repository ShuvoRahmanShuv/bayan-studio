# Bayan Studio — V7 Design System & Visual Research Reference

**Date:** 2026-12-11  
**Scope:** Unified visual language across Public Homepage (`/`), 15 Static Public SEO/Pricing/Guide Pages, Web & PWA Studio (`/studio/`), Account/Billing Modals, and Mobile-First Responsive Experience (`360px` / `390px` / `430px` / `1366px` / `1440px+`).

---

## 1. Baseline Audit Findings (Live Production Before Overhaul)

1. **Homepage (`/` at `1366×768`):** Dense 4-line technical hero paragraph clipped the bottom row of 5 demo chips at `768px` height; secondary section heading rendered too faintly against dark canvas; video HUD used emoji characters (`🔇`, `⤢`, `❚❚`) instead of unified vector icons; no homepage pricing preview or concise FAQ accordion.
2. **Public Pages (`/pricing/` & 15 SEO routes):** Used a separate dark-only `seo.css` with mismatched fonts (`Inter`/`Space Grotesk`), blocky rectangular navbar, no light/dark theme toggle, and a tall hero + notice banner that pushed all pricing cards completely below the `768px` fold.
3. **Desktop Studio (`/studio/` at `1366×768`):** Opened as a heavy form wall (large bordered dropzone + 4 stacked `<select>` elements + 5-pill AI Engine box + long legal copy + accordion) instead of a calm stage-first creative editor; sidebar footer crammed 4 utility blocks causing truncated labels.
4. **Mobile Studio (`/studio/` at `390×844`):** Stretched into a `1,896px` vertical scroll with AI provider pills wrapping across 3 rows and burying the primary CTA off-screen; lacked a dedicated mobile bottom navigation bar.

---

## 2. Extracted Patterns from 6 Reference Platforms (12 Patterns)

All references inspected directly in browser (`21st.dev`, `dribbble.com/search/video-editor-ui`, `captions.ai`, `descript.com`, `veed.io`, `runway.com`):

| # | Pattern | Source | Why It Works | Bayan Studio V7 Adaptation |
|---|---|---|---|---|
| 1 | Stage-First Media Hero | Captions.ai | Editorial serif headline + spacious media card above the fold; zero disclaimer clutter | Trim hero copy to 2 crisp lines; keep demo strip & CTA completely visible at `1366×768` |
| 2 | Compact Mode Pills Inside Composer | Captions.ai | Keeps language/mode selection lightweight instead of tall vertical form stacks | Group source/target language, track mode, and style into tight styled 2×2 grid inside composer |
| 3 | Unified Pill Header Across Every Route | 21st.dev | Consistent top bar (brand + 5–6 links + theme toggle + 1 CTA) builds SaaS trust | Share exact floating pill navbar, logo polarity, typography, and theme toggle across `/` and all 15 static pages |
| 4 | Above-the-Fold Pricing + Billing Toggle | 21st.dev/pricing | Compact header + Monthly/Annual segmented switch puts all tier cards in view immediately | Compact `/pricing/` header + slim Paddle pre-launch pill + Monthly/Annual toggle so 4 tiers sit cleanly in fold |
| 5 | Single-Row Horizontal Scroll Chips | 21st.dev Components | Prevents 3-row wrapped pill clutter on narrow phones | Convert mobile AI Engine pills and filter chips to `flex-wrap: nowrap; overflow-x: auto` with clean focus states |
| 6 | Transcript + Video Stage Split | Descript | Keeps editable captions side-by-side with live video monitor | Elevate Studio `#view-editor` split with dark theatrical canvas, pro transport toolbar, and crisp inspector tabs |
| 7 | Editorial High-Contrast Band Rhythm | Descript | High-contrast section headers create immediate visual hierarchy | Fix muted dark-mode headings to >= 7:1 contrast; alternate subtle surface bands cleanly |
| 8 | Left Tab Rail + Right Stage Showcase | Runway | Lets visitors inspect workflows interactively without wall-of-text bloat | Preserve interactive showcase stage & clean feature cards with crisp geometric SVGs |
| 9 | Hairline `1px` Dark Chrome Restraint | Dribbble Video Editors | Separates canvas, timeline, and inspector cleanly without heavy blur/glow | Replace boxy borders and heavy shadows with disciplined `1px` hairlines (`--border-subtle`) and matte `#06080C` stage |
| 10 | Compact Mobile Hero & Sticky Actions | VEED Mobile `390×844` | Puts upload and primary CTA within thumb reach without scrolling past essays | Add purpose-built Mobile Bottom Nav bar (`>=44px` targets), compact dropzone, and clean mobile sheet flow |
| 11 | Visual Style Swatch Controls | VEED | Visual caption preview cards communicate style instantly vs plain text selects | Upgrade Studio style presets & homepage showcase with crisp visual preview cards (lightweight CSS, zero extra decoders) |
| 12 | Progressive Disclosure of Telemetry | Captions.ai & Runway | Keeps engine routing, hardware checks, and legal details tucked into modals/disclosures | Show compact live status pill (`Auto · Groq + CF`) with deep config inside dedicated modal / collapsible drawer |

---

## 3. Bayan Studio V7 Design Identity ("Editorial Broadcast Studio")

### Color Architecture (Light & Dark Parity via `color-scheme` + `light-dark()`)
- **Dark Theme ("Broadcast Obsidian"):**
  - Canvas: `#080A0F` · Surface: `#10131B` · Elevated: `#161B26` · Subtle: `#1D2433` · Video Stage: `#040609`
  - Hairlines: `rgba(244, 245, 248, 0.085)` (subtle) / `rgba(244, 245, 248, 0.16)` (strong)
  - Ink: `#F5F6F8` (primary, >15:1) · `#B4BDCE` (secondary, >8.5:1) · `#8590A6` (muted, >5.2:1)
  - Primary Brand Accent: Burnished Gold `#E3BE62` (hover `#EFCF7C`, CTA ink `#090B10`)
  - Semantic: Emerald `#34D399` (verified/active) · Amber `#FBBF24` (opt-in/caution) · Coral `#F87171` (error/destructive)
- **Light Theme ("Archival Studio Paper"):**
  - Canvas: `#FAF9F6` · Surface: `#FFFFFF` · Elevated: `#F3F1EC` · Subtle: `#E9E5DC` · Video Stage: `#0A0D14` (always dark monitor!)
  - Hairlines: `rgba(17, 20, 26, 0.09)` (subtle) / `rgba(17, 20, 26, 0.17)` (strong)
  - Ink: `#11141A` (primary, >16:1) · `#495264` (secondary, >7.4:1) · `#646F82` (muted, >4.8:1)
  - Primary Brand Accent: Deep Bronze Gold `#986D14` (WCAG AA compliant on white!) · Primary CTA: Obsidian `#11141A` with Ivory `#FAF9F6` text
  - Semantic: Forest `#137953` · Ochre `#9A5B06` · Crimson `#B91C1C`

### Typography System
- **Display Serif (`--font-display`):** `Instrument Serif` — editorial headlines & hero italic emphasis.
- **UI & Headings (`--font-sans`):** `Plus Jakarta Sans` — crisp geometric readability across dense Studio controls and marketing copy (`-0.02em` tracking on headings).
- **Technical / Timecode (`--font-mono`):** `IBM Plex Mono` — timecodes (`00:00.00`), WER metrics, quota numbers, keyboard hints, `tabular-nums`.
- **RTL & South Asian Scripts:** `Noto Naskh Arabic` (with `direction: rtl; unicode-bidi: isolate`) + `Noto Sans Bengali`.
- **Fluid Scale:** Uses `clamp()` capped at `<= 2.5×` min-to-max ratio so WCAG 1.4.4 200% browser zoom always works cleanly.

### Spacing, Radii, Elevation & Motion Rules
- **Spacing Scale:** `4px` base (`--space-1: 0.25rem` through `--space-16: 4rem`).
- **Radii:** `6px` (`xs` badges/chips), `10px` (`sm` inputs/buttons), `14px` (`md` cards/panels), `20px` (`lg` modals/hero stages), `999px` (`pill` header/tabs).
- **Elevation:** Flat hairline-first surfaces (`1px solid var(--border-subtle)`) with crisp low-cost elevation shadows only on floating bars, popovers, and modals — **zero** decorative neon glow, **zero** purple gradients, **zero** heavy multi-layer `backdrop-filter` over video (protecting 4 GB RAM Android GPUs).
- **Motion & Modern Web Platform Standards:**
  - Native `<dialog>` top-layer entry/exit via `@starting-style` + `transition-behavior: allow-discrete` + `overlay`.
  - Background scroll containment on modals via `dialog:modal { overscroll-behavior: contain; }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }`.
  - Hover micro-interactions wrapped in `@media (hover: hover)`; transforms gated on `@media (prefers-reduced-motion: no-preference)`.
  - Touch targets enlarged to `>= 44px` under `@media (pointer: coarse)`.
  - Iconography: Unified `1.5px`–`1.75px` stroke inline SVGs (`currentColor`, `aria-hidden="true"`), zero generic emoji icons in chrome.
