# Bayan Studio v5.1 — Brand Identity System

**Version:** `5.1.0`  
**Brand Mark:** Architectural **Dual-Track Playhead `B`**  
**Color Direction:** Midnight Obsidian (`#0A0D14` / `#151C2C`), Warm Ivory (`#FAF9F6`), Burnished Gold (`#E2BE5B` dark / `#9E7418` light).

---

## 1. Logo Concept & Visual Rationale

The v4 placeholder icon (a single Arabic letter inside a generic dark box) was replaced with an original, minimal vector symbol engineered on a crisp `64×64` coordinate grid:

- **Left Vertical Spine (`x=14.5..21`):** Represents a video timeline playhead scrubbing through frames, forming the upright stem of **`B`**.
- **Upper Bowl (Warm Ivory `#FAF9F6` / Obsidian `#14161A`):** Represents the source speech track, containing three subtle golden acoustic waveform pulses inside the counter.
- **Lower Wider Bowl (Burnished Gold gradient `#F0D176 → #CFA43A`):** Represents the translated subtitle track, containing an active-word highlight pill inside the counter.
- **No generic AI sparkles, no religious iconography, zero clutter:** Scales cleanly from `16×16` browser favicons up to `1200×630` social share cards and monochrome watermarks.

---

## 2. Complete Brand Asset Inventory

| Variant | File Path | Purpose |
|---|---|---|
| Standalone Icon (Dark) | `frontend/public/brand/bayan-icon-dark.svg` & `bayan-icon-dark-512.png` | Dark UI navbar, favicon, app launcher |
| Standalone Icon (Light) | `frontend/public/brand/bayan-icon-light.svg` & `bayan-icon-light-512.png` | Light theme navbar & editorial surfaces |
| Monochrome Mark | `frontend/public/brand/bayan-mark-mono.svg` | `currentColor` monochrome embedding |
| Horizontal Lockup (Dark) | `frontend/public/brand/bayan-logo-horizontal-dark.svg` & `bayan-logo-dark.png` | Dark footers, docs, headers |
| Horizontal Lockup (Light) | `frontend/public/brand/bayan-logo-horizontal-light.svg` & `bayan-logo-light.png` | Light footers, print/light docs |
| Horizontal Lockup (Mono) | `frontend/public/brand/bayan-logo-mono.svg` | Single-ink usage |
| Favicon + Multi-Size `.ico` | `frontend/public/favicon.ico`, `frontend/public/icons/icon.ico`, `desktop/icon.ico` | 7 sizes (`16, 24, 32, 48, 64, 128, 256px`) |
| PWA Manifest Icons | `frontend/public/icons/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Home-screen install & maskable safe-zone |
| Open Graph / Social Card | `frontend/public/brand/bayan-og-card.svg` & `og-image.png` (`1200×630`) | `og:image` & `twitter:image` previews |
| Android Adaptive Icons | `mobile/android/app/src/main/res/mipmap-{mdpi..xxxhdpi}/ic_launcher*.png` + `values/ic_launcher_background.xml` (`#0A0D14`) | Adaptive safe-zone foreground + Obsidian background |
| Android Splash Screens | `mobile/android/app/src/main/res/drawable*/splash.png` (11 densities/orientations) | Branded native Android cold-launch splash |
| Windows Splash & About | `desktop/main.cjs` (`createSplashWindow`, `showAboutDialog`) | Native frameless loading window & Help → About v5.1.0 |

---

## 3. Cross-Platform Brand Consistency Rules

- **Website (`/`):** Theme-aware dark/light icon in floating pill navbar + horizontal wordmark lockup in footer + `og-image.png` metadata.
- **Dedicated Studio (`/studio/`):** Sidebar and mobile topbar display the new icon lockup + `"v5.1 Creative AI Workspace"` subtitle; Settings houses `"About Bayan Studio v5.1.0"`.
- **Lean Native Apps:** Heavy cinematic homepage videos (`/media/*`) are strictly excluded from Electron `desktop/package.json` (`!media/**`) and stripped during Android APK packaging so native packages remain fast and compact.
