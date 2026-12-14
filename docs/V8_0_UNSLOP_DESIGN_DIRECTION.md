# Bayan Studio V8.0 — Unslop Creative Direction & Architectural Blueprint

**Date:** 2026-12-14  
**Branch:** `feat/v8-redesign` (branched from `main` `f4de0e9`, preserving all prior commits and `campaign/launch-v6.2/`)  
**Candidate Version:** `v8.0.0` (Web Preview, Android APK/AAB, Windows NSIS Installer)  
**Methodology Credit:** Incorporates the [unslop](https://github.com/heydamir/unslop) design methodology by Damir Sokolovsky (`@heydamir`, CC BY 4.0), [apple-design-skill](https://github.com/dickwu/apple-design-skill) (MIT), [emilkowalski/skills](https://github.com/emilkowalski/skills), [reanimate](https://github.com/NiazMorshed2007/reanimate), and [motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing).

---

## 1. Honest Unslop Audit of Live V7.2 Baseline (`https://bayan-studio.pages.dev/`)

Captured on live production before modifying a single file (`1440×900` & `390×844`):

| Screen | Generic / Slop Patterns Identified on Live Pixels | V8.0 Architectural Replacement |
|---|---|---|
| Homepage Hero (`/`) | Centered AI-SaaS template stack: uppercase tracked pill eyebrow (`MULTI-AI VIDEO CAPTIONS...`), serif/italic gold accent, two rounded pills, and 5 stacked vertical list buttons on `390px` mobile pushing all video below the fold | **Asymmetric Cinema Signal Hero:** Flush editorial top bar (no floating pill chrome), left-aligned sentence-case Newsreader headline (`400` weight, zero italic, zero uppercase pill eyebrow), 1 primary + 1 secondary action, paired with a live **Signal-to-Subtitle Cinema Stage** (Particle Waveform Assembly + Liquid Cursor Reveal + 3D Product Flip between Output & Timeline) visible above the fold on desktop and immediately after actions on mobile |
| Homepage Sections (`/`) | Repetitive `#0d111a` rounded border-card grids everywhere (features, languages, workflow, platforms, pricing); fake macOS 3-dot mockup frame; awkward `9:16` + `16:9` mixed grid leaving dead whitespace under columns 1–3; card overlay colliding with burned-in video captions; floating glass header overlapping scrolled text | **Editorial Chapter Flow with Color-Flood Transitions:** Warm Carbon (`#161513`) → **Warm Archival Linen (`#F7F4EE`)** editorial chapter with SVG Brushstroke underline → **Agentic Build Signal Pipeline** → unified **Screening Room** with Grain Dissolve switching & crisp horizontal filmstrip (zero dead space, zero text over captions) → architectural **Hairline Script Specimen Ledger** (Arabic, Egyptian, Gulf, Levantine, Urdu, Persian, Bengali) → clean comparison ledger |
| Studio Intake (`/studio/`) | Tall configuration form dominating the viewport (dropzone + 4 giant `<select>` boxes + AI provider box + 6-line gold legal consent card pushing `Generate Captions` below `900px` fold); status repeated 4× on one screen; `Gemini`/`OpenRouter` pills clipped `[offscreen]` on `390px` mobile; hydration flash (`Checking engine…`) | **True NLE Creative Workstation:** Slim `228px` Warm Carbon rail (`34px` uniform rows, `1.5px` line icons, sentence-case section labels, zero emojis), slim `48px` top transport bar, full-bleed **Cinema Media Drop Stage** fitting above the fold on both `1440×900` and `390×844`, and a docked single-row **Studio Command Bar** (compact triggers for Language, Target, Mode, Style, AI Engine modal trigger, 1-line inline consent switch, and primary `Generate & Open Editor` CTA always visible) |
| Pricing (`/pricing/`) | 4 identical dark SaaS cards immediately duplicated by a 5-column table directly below; `$9/mo` pre-launch waitlist card highlighted in gold over the live free tier; flat dark yellow-border callout | **Editorial Tier Ledger:** Highlight the **live Free & Guest / Free Account** studio truthfully, present tiers in a crisp architectural ledger without duplicating a separate 4-card + 5-column wall, clean typographic pricing units, zero glows/gradients |
| Cross-Platform Drift | Native Android (`versionName "6.2.0"`, `versionCode 620`) and Windows (`desktop/package.json "6.2.0"`) lagged behind web UI | Unified `v8.0.0` version + automated `scripts/build-release-candidates.ps1` syncing Web, Android APK/AAB, and Windows NSIS installer together |

---

## 2. Five-Line Unslop Direction

- **Product:** A multilingual video captioning and translation studio that turns Arabic, Bengali, Urdu, Persian, and world-language speech into synchronized, styled, burned-in MP4 videos directly from the browser, Android, or Windows.
- **Character:** Editorial, exact, tactile.
- **World:** A 35mm post-production cutting room paired with an archival bilingual scriptorium — deep warm carbon film stock (`#12110F` / `#161513` / `#1C1A18`), warm archival linen paper (`#F7F4EE` / `#FDFBF7` / `#EFE9DF`), and a single unmistakable signal accent: **Cinema Cue Vermilion** (`#EC6A45` dark / `#B5381A` light) drawn from editing-suite cue markers and classical manuscript rubrication.
- **Moments:** (1) The Hero **Signal-to-Subtitle Stage** (acoustic particle waveform assembling into Arabic/Bengali/English typography + liquid cursor lens revealing raw audio vs. bilingual subtitles + 3D perspective flip into the live Studio timeline); (2) the **Warm Linen Color-Flood Editorial Chapter** housing the live **Agentic Pipeline Visualizer** and **Multilingual Script Specimen Ledger**; and (3) the **Screening Room** switching 5 real subtitled videos through a film-grain dissolve.
- **Signature:** A **2px Vermilion Cinema Cue Playhead** (`#EC6A45` / `#B5381A`) with a crisp mono timecode tick — used consistently on the active rail indicator, active subtitle cue, live pipeline beam, and timeline playhead, and nowhere else.

---

## 3. Verified V8.0 Design System Tokens (`0` WCAG AA Failures)

All 32 Dark & Light foreground/background pairs passed `.agents/skills/apple-design-hig/scripts/contrast.mjs --min 4.5`:

- **Dark Warm Carbon Ramp:** Deepest `#12110F`, Canvas `#161513`, Surface `#1C1A18`, Raised `#262421`, Hairline `rgba(239,233,222,0.09)`, Primary `#EFE9DE` (`15.10:1`), Secondary `#B5AEA2` (`8.29:1`), Muted `#948D82` (`5.55:1` / `4.71:1` on raised), Accent Vermilion `#EC6A45` (`5.83:1` / `4.95:1` on raised). Primary button on dark: `#EFE9DE` fill with `#161513` ink (`15.10:1`).
- **Light Warm Archival Linen Ramp:** Canvas `#F7F4EE`, Surface `#FDFBF7`, Raised `#EFE9DF`, Hairline `rgba(31,27,22,0.10)`, Primary `#1F1B16` (`15.60:1`), Secondary `#564E44` (`7.45:1`), Muted `#635A4F` (`6.16:1` / `5.60:1` on raised), Accent Vermilion `#B5381A` (`5.40:1` / `4.91:1` on raised). Primary button on light: `#1F1B16` fill with `#FDFBF7` ink (`16.56:1`).
- **Typography (100% SIL OFL / Google Fonts):**
  - Editorial Display (large headlines only, `400`–`500` weight, zero italic): `Newsreader`
  - UI & Body (sentence case everywhere, weights `400`–`500`, rare `600`): `Instrument Sans` (fallback `Plus Jakarta Sans`, `system-ui`)
  - Timecodes, Metrics & Shortcuts (`tabular-nums`): `IBM Plex Mono`
  - Arabic / Urdu / Persian (`dir="rtl"`, `letter-spacing: 0`, `line-height: 1.65`, no italic): `IBM Plex Sans Arabic` + `Noto Naskh Arabic` / `Amiri` for literary specimens
  - Bengali: `Noto Sans Bengali`
- **4px Grid & Nested Radii:** Every spacing value on the 4px scale (`4, 8, 12, 16, 20, 24, 32, 48, 64, 96`). Nested radius discipline: tags/keycaps `4px`, buttons/inputs `8px`, cards `12px`, panels/stages `16px` (never arbitrary pills everywhere).
- **Icons:** Zero emojis anywhere in UI chrome. Unified `16px` / `1.5px`-stroke inline line icons aligned in fixed-width columns.

---

## 4. Coordinated Signature Motion Architecture (`frontend/src/signature-motion.ts`)

| Effect | Where It Lives | Implementation & Guardrails |
|---|---|---|
| **Particle Assembly** | Hero Cinema Signal Stage (`/`) | Lightweight Canvas 2D acoustic particles (DPR capped `<=2`, paused off-screen via `IntersectionObserver`, bypassed on `prefers-reduced-motion`) assembling between raw waveform bars and multilingual script anchors (`بَيَان` · `বাংলা` · `English`) |
| **Liquid Cursor Reveal** | Hero Cinema Signal Stage (`/`) | Pointer-tracked circular organic reveal clip (`clip-path: circle(...)`) sweeping raw acoustic video vs. synchronized bilingual subtitle overlay (tap/toggle fallback on touch phones) |
| **3D Product Flip** | Hero Cinema Signal Stage (`/`) | Interactive `perspective(1400px) rotateY(180deg)` 3D toggle flipping between Finished Subtitled Video Output and Live Multi-Track Studio Timeline |
| **Agentic Build Visualization** | Warm Linen Chapter (`/`) | Interactive 5-node real-output pipeline rail with animated signal packet beam traveling Audio → ASR → Translation → Word Timing → Burn-In MP4 |
| **Color Flood Transition** | Hero → Editorial Chapter → Screening Room (`/`) | Smooth scroll-linked chapter transition flooding Warm Carbon `#161513` → Warm Archival Linen `#F7F4EE` → Deep Carbon `#12110F` |
| **Brushstroke Transition** | Editorial Thesis & Chapter Headers (`/`) | Hand-drawn SVG `stroke-dashoffset` vermilion rubrication underline revealed via `IntersectionObserver` |
| **Grain Dissolve Reveal** | Screening Room 5-Reel Switcher (`/`) | Subtle `260ms` film-grain opacity dissolve overlay when switching between the 5 real Bayan Studio video demos |
| **3D Page Flythrough** | Scroll-linked depth on Screening Room & Studio Showcase (`/`) | Compositor-only `perspective(1200px) rotateX / translateZ` scroll settle via passive scroll + rAF (strictly disabled on `prefers-reduced-motion` and mobile `<768px`) |
| **Object Click Momentum** | Primary CTAs, Reel Switchers & Studio Actions (`/`, `/studio/`) | WAAPI spring-damped tactile press/rebound (`scale(0.955)` → `1.012` → `1.0`, `190ms`) |
| **Hyperspace Tunnel** | Optional Launch Portal (`Open Studio` on desktop `/`) | Brief `380ms` radial warp tunnel overlay on desktop click into `/studio/` (immediately skipped under `prefers-reduced-motion`, modifier clicks, or slow/mobile devices) |
