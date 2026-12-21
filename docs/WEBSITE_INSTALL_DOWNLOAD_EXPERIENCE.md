# Bayan Studio — Website Navigation & `#install` Download Center (V8.4)

## 1. Top Navigation Redesign (`Install · Studio · Plans`)
Visitors no longer need to scroll to the footer or hunt through GitHub to install Bayan Studio:
- **Desktop Top Rail (`56px` sticky):** Leads with three unmistakable primary options — **Install** (`#install` with download icon and subtle Vermilion highlight), **Studio** (`/studio/` opening the real working app), and **Plans** (`#pricing` on homepage / `/pricing/` on SEO pages) — followed by quiet secondary links (`Languages`, `Privacy`, `বাংলা`) and primary `Studio` CTA.
- **Hero Section:** Pairs primary **Open Studio** (`/studio/`) directly with **Install Bayan Studio** (`#install`).
- **Mobile Navigation (`360px`, `390px`, `430px`):** Keeps **Install** AND **Studio** immediately visible and tappable directly inside the top header bar (`>= 36px` height, `0px` horizontal overflow), backed by a fixed accessible mobile navigation drawer (remediated the prior `drawer.showModal()` crash on `<div id="mobile-nav-drawer">`).

## 2. Smooth Scroll & Sticky-Header Offset Behavior
- Implemented using Modern Web Guidance (`scroll-completion-effects`):
  - CSS `scroll-margin-top: 72px` on `#install`, `#pricing`, and `#showreel` ensures the `56px` sticky header never clips section headings.
  - Clicking **Install** prevents full page reload, closes any open mobile drawer, smoothly scrolls via `scrollIntoViewAsync()` (with Promise feature-detection + `scrollend`/idle fallback and rapid-click supersession guard), briefly highlights `#install-center-frame` with a Vermilion border rim after scroll settles, moves keyboard focus to `#install-heading` with `{ preventScroll: true }`, and announces navigation to screen readers via `#install-live-status`.
  - Respects `prefers-reduced-motion: reduce` with instant scroll and no highlight animation.

## 3. Bottom-of-Homepage Download Center (`#install`)
Placed cleanly above the footer with explicit platform separation matching the Cinema Subtitle Lab visual language:
- **Mobile — Android Card:** Android vector icon, current approved version badge, exact APK size (`8.4 MB`), `Android 6.0+ (API 23)`, release date, primary direct **Download APK** button linking directly to `BayanStudio-Android.apk` (never repo homepage, never consumer AAB), concise 3-step install instructions, and copyable SHA-256 checksum.
- **PC — Windows Card (Two Clear Options):**
  - **Option 1 — Direct Installer (`.exe`):** Exact file size (`88.6 MB`), `Windows 10 / 11 x64`, release date, direct **Download Installer (.exe)** button, and copyable SHA-256 checksum.
  - **Option 2 — Official Microsoft Store:** Authentic four-color Microsoft Store badge linking directly to verified official listing `https://apps.microsoft.com/detail/9MZNZZ27GZFW` (`Store ID: 9MZNZZ27GZFW`, Microsoft-signed MSIX, automatic Store updates).
- **Companion Strip — Use Bayan Studio Online:** Direct **Open Web Studio** (`/studio/`), optional **Install Web App (PWA)** trigger, plus secondary links to `SHA256SUMS.txt` and all GitHub releases.

## 4. Approved-Artifact Discipline
Hydrated dynamically from `frontend/src/version.ts` (generated from root `version.json`). While V8.4 is in candidate review, `#install` serves only the live, HTTP-200 verified `v8.3.0` GitHub Release binaries and live `9MZNZZ27GZFW` Microsoft Store listing so zero broken or unapproved download links ever reach visitors.
