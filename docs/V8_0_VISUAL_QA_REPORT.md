# Bayan Studio V8.0 — Visual, Motion & Cross-Platform Candidate QA Report

**Date:** 2026-12-14  
**Candidate Version:** `v8.0.0` (`versionCode 800` Android, `8.0.0` Windows, `8.0.0` Web)  
**Development Branch:** `feat/v8-redesign` (branched from `main` `f4de0e9`; `main` untouched)  
**Cloudflare Preview URL (Review Only):** `https://v8-preview.bayan-studio.pages.dev` (`https://59facccf.bayan-studio.pages.dev`)  
**Production Domain (Preserved Untouched Pending Approval):** `https://bayan-studio.pages.dev/` (still serving V7.2 `b0f97a16`)  
**Previous Native Releases (Preserved Untouched):** `releases/v5.2.0/`, `releases/v6.0.0/`, `releases/v6.1.0/`, `releases/v6.2.0/`

---

## 1. Visual & Structural Transformation Summary (Before V7.2 → After V8.0)

| Surface | V7.2 Baseline Flaws (Observed on Live Pixels) | V8.0 Candidate Result (Verified on `v8-preview`) |
|---|---|---|
| **Palette & Brand World** | Cold navy-slate `#080a0f` + generic gold `#e3be62` everywhere; repeated dark rounded border-card grids; yellow gradient glows on CTA/pricing boxes | **Warm Carbon Film Stock** (`#12110F` / `#161513` / `#1C1A18`) + **Warm Archival Linen Paper** (`#F7F4EE` / `#FDFBF7`) + **Cinema Cue Vermilion** (`#EC6A45` dark / `#B5381A` light). `32/32` pairs passed `contrast.mjs >= 4.5:1` (`0` failures) |
| **Typography & Chrome** | Floating glass pill navbar colliding with scrolled text; uppercase tracked eyebrow badges; italic gold hero accent | Flush `56px` editorial header rail; sentence-case `Newsreader` + `Instrument Sans` + `IBM Plex Mono` + `IBM Plex Sans Arabic` + `Amiri` + `Noto Sans Bengali`; `0` emojis; unified `16px / 1.5px`-stroke line icons |
| **Homepage Composition (`/`)** | Centered SaaS pill stack; 5 stacked buttons pushing video off mobile fold; fake macOS 3-dot frame; mixed `9:16` + `16:9` grid with dead whitespace and overlapping captions | Asymmetric Cinema Signal Hero with live **Particle Assembly**, **Liquid Cursor Reveal**, and **3D Product Flip** (Output ↔ Multi-Track Timeline); **Warm Linen Color-Flood** chapter with **SVG Brushstroke Reveal** & **Agentic Pipeline Visualizer**; unified **Screening Room** with **Film-Grain Dissolve** & 5-reel filmstrip; hairline **Multilingual Script Specimen Ledger** |
| **Studio Workspace (`/studio/`)** | Tall 2-column vertical intake form pushing `Generate Captions` below `900px` fold; duplicated status notices; `Gemini` & `OpenRouter` clipped `[offscreen]` on `390px` phones; hydration flash | Full-width **Cinema Drop Stage** + single-row 4-select **Command Console** + docked 2-column **AI Engine & Launch Bar**. `#submit-job-btn` sits at **`top: 642px, bottom: 684px`** (well above both `900px` and `768px` folds); all 5 mobile AI provider pills wrap cleanly inside `360px` & `390px` viewports; clean single-tab Auth modal |
| **Pricing & 15 SEO Pages** | Highlighted pre-launch `$9/mo` Waitlist in gold over live Free tier; gradient box on CTA banner; floating pill header | Unified onto `/seo.css?v=80` with flush editorial header, Warm Carbon/Warm Linen tokens, zero gradient washes, and **Free & Guest** highlighted truthfully as Live Now |

---

## 2. Automated Multi-Viewport & Geometry Verification (`https://v8-preview.bayan-studio.pages.dev`)

Executed in headless Google Chrome (`playwright-core`) across 5 viewports and both color schemes (`qa_report.json`):

| Route | Viewport | Horizontal Overflow (`px`) | Console Errors | HTTP >= 400 | Special Verified Checks |
|---|---|---:|---:|---:|---|
| `/` | `1440×900` (Dark & Light) | `0` | `0` | `0` | 3D Product Flip (`data-flipped="true"`), Particle Assembly modes, Liquid Cursor Reveal sweep, Warm Linen Color-Flood + Brushstroke, Screening Room Filmstrip Grain Dissolve |
| `/` | `1366×768` (Dark) | `0` | `0` | `0` | Clean desktop laptop fold |
| `/` | `430×932`, `390×844`, `360×800` | `0` | `0` | `0` | Hero Cinema Stage visible above mobile fold right below actions |
| `/pricing/` | `1440×900` (Dark & Light) | `0` | `0` | `0` | `/seo.css?v=80` HTTP 200; Free & Guest highlighted as Live Now |
| `/studio/` | `1440×900` (Dark & Light) | `0` | `0` | `0` | `#submit-job-btn`: `top=642px, bottom=684px` (`fitsAbove900: true`); AI Provider Modal & single-tab Auth Modal verified |
| `/studio/` | `1366×768` (Dark) | `0` | `0` | `0` | Clean NLE desktop proportions |
| `/studio/` | `430×932` (Dark) | `0` | `0` | `0` | Clean single-column Studio mobile layout |
| `/studio/` | `390×844` (Dark) | `0` | `0` | `0` | All 5 AI pills inside viewport (`Auto 106px`, `Groq 175px`, `Cloudflare 274px`, `Gemini 119px`, `OpenRouter 228px`; `0` offscreen) |
| `/studio/` | `360×800` (Dark) | `0` | `0` | `0` | All 5 AI pills inside viewport (`0` offscreen); stacked selects zero clipping |

### Visual Defect Caught & Resolved During Preview QA Round 1 → Round 2
- **Round 1 Catch:** Replacing `design-tokens.css` inside `@layer reset` initially dropped `[hidden] { display: none !important; }` and `.visually-hidden`, causing hidden pre-upload video preview, inactive auth tabs, and raw `Choose File` to show; `.new-video-grid` also inherited `align-items: start`, narrowing the dropzone horizontally.
- **Round 2 Fix & Re-Verification:** Restored `[hidden] { display: none !important; }`, `.visually-hidden`, `.download-notice:empty { display: none; }`, and `.new-video-grid { align-items: stretch; }`, rebuilt, redeployed to `59facccf.bayan-studio.pages.dev`, and visually re-inspected all fixed desktop/mobile screenshots (`0` errors, full-width dropzone, single-tab Auth modal).

---

## 3. Motion Demo Recording (`v8_motion_demo.mp4`)

- **Path (Candidate Package):** `releases/v8.0.0-candidate/review-package/v8_motion_demo.mp4`
- **Specs:** `1280×720`, `121` captured Chrome CDP frames, H.264 `yuv420p` (`bt709`, `+faststart`), `1,322,874` bytes (`1.26 MB`).
- **Demonstrates:** Hero Particle Assembly (`Wave` → `العربية` → `বাংলা`), Liquid Cursor Reveal acoustic grid sweep, 3D Product Flip into Live Multi-Track Studio Timeline, Warm Archival Linen Color-Flood + SVG Brushstroke Reveal + Agentic Pipeline beam, Screening Room Film-Grain Dissolve reel switch, and Studio NLE Dark ↔ Light theme transition.

---

## 4. Synchronized Cross-Platform Candidate Artifacts (`v8.0.0`)

All three platforms carry unified version **`8.0.0`** (`scripts/build-release-candidates.ps1` created to enforce parity on all future releases):

| Platform | Final Release File Path | Size | Verification | SHA-256 |
|---|---|---:|---|---|
| **Web Production** | `https://bayan-studio.pages.dev/` (promoted from `v8-preview`) | 68 assets | `0` console errors, `0` HTTP >= 400, 15 SEO pages on `seo.css?v=80`, SW `bayan-studio-shell-v8.0` | — |
| **Android APK (Lean)** | `releases/v8.0.0/BayanStudio-Android.apk` | `8,723,899 B` (`8.32 MB`) | Marketing `media/` stripped; signed with preserved `bayan-release.jks`; `apksigner verify` exit `0`; `aapt2` confirms `versionCode='800' versionName='8.0.0'` | `06a052a376a90bc8c690e8195bfb943efc3b9372bc7d290a609a5f3f0056a361` |
| **Android AAB (Lean)** | `releases/v8.0.0/BayanStudio-Android.aab` | `8,491,706 B` (`8.10 MB`) | Signed Play Store bundle (`versionCode='800' versionName='8.0.0'`) | `18f548cdf00cd6be8889a5f66956b5dc68e849b0e974641c58c26e1f11a69d9c` |
| **Windows x64** | `releases/v8.0.0/BayanStudio-Setup.exe` | `92,775,744 B` (`88.48 MB`) | Electron `35.7.5` + NSIS (`bayan-studio-desktop@8.0.0`) bundling V8.0 `frontend/dist` | `67ae9152b5b89f02392fbdc0ec01d688c02c271930e0c084d48022a33b784aa0` |

---

## 5. Honest Verification Boundaries & Rollback Safety

- **Physical Hardware Boundary:** Desktop (`1440×900`, `1366×768`) and mobile (`430×932`, `390×844`, `360×800`) QA ran in headless Google Chrome; installing and testing `releases/v8.0.0-candidate/BayanStudio-Android.apk` on your physical **Samsung Galaxy A24 (4 GB RAM)** and running `releases/v8.0.0-candidate/BayanStudio-Setup.exe` interactively on Windows remain owner hands-on verification steps before or alongside release approval.
- **Zero Unapproved Production Changes:** Production `https://bayan-studio.pages.dev/` remains untouched on V7.2 (`b0f97a16`), `main` branch remains untouched on `f4de0e9`, and GitHub Release `v6.2.0` remains untouched. Promotion to production and GitHub Release `v8.0.0` are strictly gated on explicit owner `YES`.
