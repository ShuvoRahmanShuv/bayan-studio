# Bayan Studio v5.1.1 — Video Playback Performance & Smoothness Report

**Production URL:** `https://bayan-studio.pages.dev/`  
**Cloudflare Pages Deployment:** `9631f709.bayan-studio.pages.dev` (promoted to `main`)  
**Test Hardware:** HP EliteBook 840 G6 (Intel Core i5-8265U 4C/8T, 16 GB RAM, Intel UHD Graphics 620, Windows 11, 60 Hz display)  
**Browsers Verified:** Google Chrome (`1920×1080`, `1366×768`, `390×844`, `360×800`) and Microsoft Edge (`1366×768`, `390×844`)

---

## 1. Root Cause Analysis

Before changing any code or media, we audited all 6 homepage video assets via `ffprobe` + 2D FFT phase-correlation frame-to-frame motion analysis and profiled the live website in Chrome and Edge via DevTools Protocol (`HTMLVideoElement.getVideoPlaybackQuality()`, `requestVideoFrameCallback`, and `Performance.getMetrics`). Four compounding root causes were confirmed:

1. **Baked-in FFmpeg `zoompan` integer-pixel snapping & temporal noise flicker (Primary cause of visible shaking/jitter):**
   - The original generator script applied FFmpeg `zoompan` on low-overscan (`1.25×`) still plates (`1600×900` for hero; `1200×675` / `675×1200` for demos) combined with `-loop 1` and temporal `noise=alls=4:allf=t+u`.
   - Because `zoompan` truncates crop `(x, y, w, h)` to whole integers on each frame, slow camera motion froze for 18–43 of 47 frames and then snapped abruptly by `0.62–1.86 px` in a single frame. `hero-bg.mp4` shook back and forth on **29 of 47 frames** with **`2.51 px/frame²`** peak acceleration jitter; `demo4-bengali-podcast.mp4` froze for **43 of 47 frames** then teleport-snapped **`1.86 px`**.
2. **24 FPS 3:2 pulldown judder + 10-second keyframe GOPs:**
   - All videos were encoded at `24/1` fps (producing alternating `33.3 ms` / `50.0 ms` 3:2 telecine judder on standard 60 Hz laptop and phone displays) with default 250-frame GOPs (`demo2` and `demo3` had only a single keyframe at `0.000s` for the entire 7–10s clip), stalling loop/resume decoding.
3. **Six simultaneous H.264 decoders + GPU `filter`/`backdrop-filter` readbacks over live video:**
   - The previous showreel allowed 5 cards plus `#featured-demo-video` (**6 active decoders simultaneously**) on Intel UHD 620, crashing real playback to **`13.9–16.7 FPS`** with **`100.0 ms` p95** and **`499.5 ms` max** frame stalls.
   - `.hero-bg-video` applied a live CSS `filter: brightness(0.76) contrast(1.06) saturate(0.95)` + `transform: scale(1.02)`, while 4 `backdrop-filter: blur(...)` overlays sat directly over the playing hero `<video>` (and 3 more over demo videos), forcing per-frame GPU video-texture readbacks and causing **`11.6%–15.6%`** dropped frames on the hero video alone.
4. **Offscreen `setInterval` layout thrashing + 7-day HTTP media cache:**
   - The `#interactive-studio` waveform ticker mutated `bar.style.height` (with `transition: height 180ms`) and rebuilt caption DOM nodes every `520 ms` even while completely offscreen, generating **`249–328` layout reflows** in 14 seconds.
   - `frontend/public/_headers` sets `Cache-Control: public, max-age=604800` on `/media/*`, so returning browsers required versioned query strings (`?v=511`) to fetch the newly encoded assets immediately.

---

## 2. Files Changed

- `frontend/public/media/hero-bg.mp4`, `hero-bg-lite.mp4`, `hero-bg.webm`, `hero-poster.jpg` — Replaced with 64-bit sub-pixel bicubic 30 fps CFR seamlessly looping hero assets (`720p30` HD + `480p30` mobile/low-power variant).
- `frontend/public/media/demo1-arabic-doc.*` through `demo5-urdu-short.*` (`.mp4`, `.webm`, `-poster.jpg`) — Re-rendered single-generation 30 fps CFR sub-pixel demos with HarfBuzz libass burned subtitles and 2-second keyframes.
- `frontend/src/landing.ts` — Added `detectPlaybackProfile()` (device-aware `reduced` / `mobile` / `balanced` / `high` tiers), unified `reconcilePlayback()` scheduler (hero exclusive priority, capped concurrency, hover promotion, seamless pause/resume without `currentTime` resets, `visibilitychange` handling), `?v=511` media cache busting, and `IntersectionObserver`-gated `scaleY()` waveform animation.
- `frontend/src/landing.css` — Removed live CSS `filter` and `transform: scale(1.02)` from `.hero-bg-video`, removed `backdrop-filter` blur layers over active `<video>` surfaces, added `contain: layout paint` and `translateZ(0)` GPU layer isolation on video containers, removed hover vertical-shift transform on active `.reel-card` containers, removed vertical slide transform from video `.reveal-up` grids, and switched `.stage-waveform i` to compositor-only `transform: scaleY(...)`.
- `frontend/index.html` — Updated all `/media/` references with `?v=511` and removed premature HTML `autoplay` on offscreen `#featured-demo-video`.
- `frontend/public/sw.js` & `frontend/src/pwa.ts` — Bumped PWA cache version to `bayan-studio-shell-v5.3` (maintaining `/media/` and `Range` bypass).
- **Native Windows / Android packages:** Not rebuilt because desktop and Android builds intentionally exclude homepage `/media/` marketing videos and share no changed `/studio/` application code.

---

## 3. Video Asset Optimizations

All homepage videos were regenerated without FFmpeg `zoompan` or temporal noise, using exact 64-bit floating-point separable Catmull-Rom bicubic sub-pixel sampling piped directly into a single FFmpeg H.264 encode pass (`libx264`, High@L3.1, `-tune film`, `-fps_mode cfr -r 30`, `-g 60 -keyint_min 60 -sc_threshold 0 -bf 2`, `yuv420p` TV range `bt709`, `+faststart`, AAC 44.1 kHz 96 kbps):

| Asset | Resolution | FPS / Mode | Keyframes (GOP) | Size (MP4 / WebM) | Special Optimization |
|---|---|---|---:|---:|---|
| `hero-bg.mp4` | `1280×720` | `30/1` CFR | Every `2.0s` (`0,2,4,6,8,10s`) | `1232.6 KB` / `932.2 KB` | Seamless 3-scene loop (Scene 3 crossfades into Scene 1); baked obsidian grade |
| `hero-bg-lite.mp4` | `854×480` | `30/1` CFR | Every `2.0s` (`0,2,4,6,8,10s`) | `613.1 KB` | Auto-selected on mobile (`<768px`) & low-RAM/low-core devices |
| `demo1-arabic-doc.mp4` | `960×540` | `30/1` CFR | Every `2.0s` | `1855.0 KB` / `1105.1 KB` | Single-gen HarfBuzz ASS burn-in, smooth push-in |
| `demo2-bilingual-rtl.mp4` | `540×960` | `30/1` CFR | Every `2.0s` | `1213.7 KB` / `821.8 KB` | Single-gen HarfBuzz bilingual RTL burn-in |
| `demo3-tiktok-karaoke.mp4` | `540×960` | `30/1` CFR | Every `2.0s` | `909.1 KB` / `612.4 KB` | Active-word karaoke timing at 30 fps |
| `demo4-bengali-podcast.mp4` | `960×540` | `30/1` CFR | Every `2.0s` | `775.4 KB` / `1030.9 KB` | Smooth horizontal studio pan (0 snap jumps) |
| `demo5-urdu-short.mp4` | `540×960` | `30/1` CFR | Every `2.0s` | `448.2 KB` / `543.1 KB` | Smooth sub-pixel drift, rounded social pills |

---

## 4. Before / After Measurements

### A. Baked-In Pixel Motion Smoothness (2D FFT Phase Correlation)

| Video Asset | Snap Jumps `>0.65 px` (Before → After) | Max 1-Frame Step `px` (Before → After) | Max Accel Jitter `px/f²` (Before → After) | Keyframe Spacing (Before → After) |
|---|---:|---:|---:|---|
| `hero-bg.mp4` | `29` → **`0`** | `1.762` → **`0.129`** (`13.7×`) | `2.508` → **`0.070`** (`35.9×`) | `7.0s` → **`2.0s`** |
| `demo1-arabic-doc.mp4` | `5` → **`0`** | `1.247` → **`0.015`** (`83.1×`) | `1.297` → **`0.014`** (`91.3×`) | `10.4s` → **`2.0s`** |
| `demo2-bilingual-rtl.mp4` | `6` → **`0`** | `1.401` → **`0.026`** (`53.5×`) | `1.416` → **`0.018`** (`80.9×`) | None (`>10s`) → **`2.0s`** |
| `demo3-tiktok-karaoke.mp4` | `8` → **`0`** | `1.289` → **`0.058`** (`22.3×`) | `1.766` → **`0.042`** (`42.5×`) | None (`>7s`) → **`2.0s`** |
| `demo4-bengali-podcast.mp4` | `4` → **`0`** | `1.856` → **`0.080`** (`23.3×`) | `1.856` → **`0.072`** (`25.9×`) | `10.4s` → **`2.0s`** |
| `demo5-urdu-short.mp4` | `0` → **`0`** | `0.615` → **`0.039`** (`15.9×`) | `0.626` → **`0.034`** (`18.5×`) | `6.0s` → **`2.0s`** |

### B. Live Browser Playback & Compositor Telemetry (`https://bayan-studio.pages.dev/`)

| Browser & Viewport | Hero FPS & Startup Drop % (Before → After) | Hero Steady-State Drops on Resume (After) | Featured Spotlight FPS & Drops (Before → After) | Showreel Grid Active Decoders & Card FPS (Before → After) | Layout Count in 14s (Before → After) |
|---|---|---:|---|---|---:|
| Chrome `1920×1080` | `24.1` (`15.58%`) → **`30.0` (`5.56%`)** | **`0`** (`10→10`) | `13.9` (`3/86`, `499.5ms` stall) → **`29.1` (`3/109`)** | `6` @ `13.9–16.7 fps` (`100ms` p95) → **`2` @ `29.5–29.9 fps` (`33.5ms` p95, `0` drops)** | `249` → **`18`** (`-92.8%`) |
| Chrome `1366×768` | `24.0` (`11.61%`) → **`30.0` (`6.21%`)** | **`0`** (`11→11`) | `13.9–16.7` → **`29.6` (`0/107`, `0.00%`)** | `6` @ `~15 fps` → **`2` @ `28.3–28.7 fps` (`0` drops)** | `300` → **`31`** (`-89.7%`) |
| Chrome `390×844` | `24.0` (`13.64%`) → **`30.0` (`3.25%`, 480p lite)** | **`0`** (`5→5`) | `~24` → **`29.6` (`0/108`, `0.00%`)** | `1` → **`1` @ `29.7 fps` (`0/108`, `33.6ms` p95)** | `328` → **`14`** (`-95.7%`) |
| Chrome `360×800` | `22.7` (`15.23%`) → **`29.7` (`3.43%`, 480p lite)** | **`0`** (`6→6`) | `~24` → **`29.7` (`0/108`, `0.00%`)** | `1` → **`1` @ `30.0 fps` (`0/109`, `33.5ms` p95)** | `318` → **`13`** (`-95.9%`) |
| Edge `1366×768` | `23.9` (`12.16%`) → **`28.9` (`9.15%`)** | **`0`** (`15→15`) | `~15` → **`29.9` (`0/109`, `0.00%`, `33.7ms` p95)** | `6` → **`2` @ `29.1–29.4 fps` (`0/107`, `33.7ms` p95)** | `312` → **`12`** (`-96.2%`) |
| Edge `390×844` | `24.0` (`13.24%`) → **`30.0` (`4.91%`, 480p lite)** | **`0`** (`8→8`) | `~24` → **`29.7` (`0/108`, `0.00%`)** | `1` → **`1` @ `29.6 fps` (`0/109`)** | `327` → **`14`** (`-95.7%`) |

*Note: Hero startup drops (`5–15` frames in the first ~0.5s) occur solely during initial cold-load HTML/CSS/font parse; after initial startup, steady-state playback across all 6 browser/viewport runs recorded **`0` dropped frames** at `33.4–33.6 ms` p95 frame pacing.*

---

## 5. Device Tier Behavior Verified

- **High-performance desktop (`>=1440px`, `>=12` threads, `>=16 GB` RAM):** `hero-bg.mp4` (`1280×720 @ 30fps`), max `3` concurrent showreel videos.
- **Balanced laptop (`HP EliteBook i5-8265U`, 8 threads, Intel UHD 620):** `hero-bg.mp4` (`1280×720 @ 30fps`), Hero solo priority (`1`), Showreel capped at max `2` concurrent videos with instant hover promotion.
- **Mobile & low-powered devices (`<768px`, coarse pointer, `<=4` threads or `<=4 GB` RAM, `3g`):** Auto-selects `hero-bg-lite.mp4` (`854×480 @ 30fps`, `613 KB`) and caps active playback to `1` video at a time.
- **Reduced Motion & Data Saver (`prefers-reduced-motion: reduce`, `saveData`, `2g`/`slow-2g`):** Disables autoplay (`0` concurrent), displays crisp posters with manual click-to-play preserved.

---

## 6. Live Deployment Verification

- **Public URLs verified:** `https://bayan-studio.pages.dev/` (HTTP 200) and `https://bayan-studio.pages.dev/studio/` (untouched, production bundle verified).
- **Audio & interactive playback verified on live production (`Chrome 1366×768`):**
  - Featured Spotlight unmute click: `muted: false`, `paused: false`, `droppedFrames: 0 / 210` (`0.00%`), `audioDecodedBytes: 80,973`, `error: null`.
  - Cinema Lightbox expand click: `dialogOpen: true`, `muted: false`, `paused: false`, `audioDecodedBytes: 23,432`, `error: null`.
  - Scroll away & return to Hero: `hero_resumed_without_reset = True` on `6/6` browser runs (`currentTime` resumed seamlessly from `5.68s → 8.36s` without restarting).
  - Console errors across all 6 runs: **`0`**.
  - Visual screenshot audit confirmed clean framing, legible obsidian-and-gold typography, sharp HarfBuzz RTL & karaoke captions, and zero layout overflow on both `1366×768` desktop and `390×844` mobile.
