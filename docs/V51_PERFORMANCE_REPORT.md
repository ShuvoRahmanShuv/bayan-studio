# Bayan Studio v5.1 — Homepage Video & Bundle Performance Report

**Live Production URL:** `https://bayan-studio.pages.dev/`  
**Build Verification Date:** December 9, 2026 (`tsc --noEmit && vite build`, `exit 0`, `5.42 s`).

---

## 1. Production Bundle Metrics (v5.1)

| Asset / Chunk | Raw Size | Gzip Size | Loaded On |
|---|---:|---:|---|
| `dist/index.html` | `51.38 kB` | `11.65 kB` | `/` (Marketing Homepage) |
| `dist/assets/main-*.css` | `34.17 kB` | `7.29 kB` | `/` |
| `dist/assets/main-*.js` + `theme-*.js` | **`22.04 kB`** (`18.64` + `3.40`) | **`8.30 kB`** (`6.81` + `1.49`) | `/` (Zero AI Worker, Zero `mp4-muxer`) |
| `dist/studio/index.html` | `44.14 kB` | `9.63 kB` | `/studio/` |
| `dist/assets/studio-*.js` + `theme-*.js` | `127.47 kB` | `35.57 kB` | `/studio/` |
| `dist/assets/videoBurnIn-*.js` | `42.00 kB` | `13.70 kB` | Lazy dynamic import only on MP4 export |
| `dist/assets/aiWorker-*.js` | `563.64 kB` | — | Web Worker only on AI inference |
| Largest single deployed file (`demo1-arabic-doc.mp4`) | `664.7 KB` | — | Well under Cloudflare Pages `25 MiB` cap |

---

## 2. Video Delivery & Playback Guardrails

1. **Zero Eager Demo Preloading:** All 5 showreel `<video>` elements ship with `preload="none"` and empty `<source>` lists (`data-src-webm` / `data-src-mp4`). Initial page paint downloads **0 bytes** of showreel demo videos.
2. **Prioritized LCP Poster:** `<link rel="preload" as="image" href="/media/hero-poster.jpg" fetchpriority="high">` renders the hero visual instantaneously (`57.8 KB`), then attaches `hero-bg.webm` (`303.0 KB`) inside `requestAnimationFrame` after first paint.
3. **IntersectionObserver & Concurrency Cap:** Showreel videos attach sources only when scrolling within view (`threshold: 0.35`), automatically pause when scrolled offscreen or when the browser tab becomes hidden (`visibilitychange`), and enforce a strict concurrent playback cap of **`<= 2` active videos on desktop (`>= 1024px`)** and **`<= 1` active video on mobile/tablet (`< 1024px`)**.
4. **Accessibility & Bandwidth Respect:** When `prefers-reduced-motion: reduce` or `navigator.connection.saveData === true` is active, autoplay is automatically skipped and crisp captioned posters remain interactive on user click.
5. **PWA Cache Discipline (`bayan-studio-shell-v5.1`):** Service Worker precaches the new v5.1 icons, brand SVGs, `/` and `/studio/` shell with Network-First HTML navigation, while explicitly skipping `/media/*` so multi-video marketing files never bloat offline PWA storage. Edge CDN headers serve `/media/*`, `/brand/*`, and `/icons/*` with `Cache-Control: public, max-age=604800`.

---

## 3. Live Production Verification Summary (`https://bayan-studio.pages.dev/`)

- **Console Errors:** `0`
- **Page Errors:** `0`
- **HTTP `>= 400` Responses:** `0`
- **Localhost Requests:** `0`
- **CDN Asset Status:** `200 OK` verified on `/`, `/studio/`, `/media/hero-bg.webm`, `/media/hero-bg.mp4`, `/media/demo1-arabic-doc.webm`, `/media/demo2-bilingual-rtl.webm`, `/brand/og-image.png`, `/favicon.ico`.
- **Responsive Zero Overflow:** `0px` horizontal scroll verified across all 6 viewports (`1920`, `1440`, `1366`, `768`, `390`, `360`).
