# Bayan Studio V7.2 — Signature Motion, Performance, Gesture & Resilience Review

**Date:** 2026-12-11  
**Framework Applied:** Emil Kowalski's 13 installed project skills (`.agents/skills/`: `apple-design`, `animate`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `choreograph`, `animation-performance`, `gestures`, `mobile-native`, `break-ui`, `fix-layout-shift`, `interrupt-ui`, `learn-taste`).  
**Hardware Reference:** Intel i5-8265U / Intel UHD 620 laptop + 3–4 GB RAM Android phone target (Samsung Galaxy A24 profile).

---

## 1. Animation Opportunity Gate (`find-animation-opportunities`)

### Shipped High-Value Motion
| Moment | Surface | Why Motion Earns Its Place | Implementation |
|---|---|---|---|
| Hero opening wave | `/` | Establishes editorial hierarchy on arrival without blocking interactive controls | Non-uniform CSS `@keyframes heroRise` / `heroFade` (`0ms / 65ms / 115ms / 155ms`, `12px` lift, `animation-fill-mode: backwards`) |
| Physical press response | `/`, `/pricing/`, `/studio/` | Instant tactile confirmation under finger or mouse before async/route transitions | `transform: scale(0.97)` at `--t-press: 130ms cubic-bezier(0.23, 1, 0.32, 1)` |
| Mobile Studio drawer & swipe-to-dismiss | `/studio/` (`<=980px`) | Spatial continuity + 1:1 finger tracking matching native iOS/Android drawer physics | `initMobileDrawerGesture()` + `--t-drawer: 420ms cubic-bezier(0.32, 0.72, 0, 1)` |
| Toast feedback pill | `/studio/` | Soft arrival/exit without snapping layout or trapping clicks | `data-visible="true|false"` `translateY(10px) scale(0.97)` → `0` (`--t-med`) |
| Drawer backdrop dim | `/studio/` | Progressive scrim linked 1:1 to drag progress and smoothly faded on tap | `data-visible="true|false"` opacity transition + live JS opacity during `data-swiping` |

### Explicitly Kept Still (Zero-Motion Budget)
- **Caption editor rows & inline timecode inputs:** High-frequency editing (dozens of edits per minute); animation slows down skilled editors.
- **Video preview stage & timeline playhead:** Must track `video.currentTime` at exact frame cadence with zero CSS transition lag.
- **Floating navbar & homepage demo showcase stage:** Stationary anchors so the choreographed hero copy has a stable reference frame.
- **SEO content cards & comparison tables (`/pricing/`, `/arabic-video-subtitles/`, etc.):** Pure reading/decision surfaces where scroll-triggered pop-ins add fatigue without communicating state.

---

## 2. Animation Review & Upgrade Findings (`review-animations` & `improve-animations`)

| Audit Finding (V7.1 Baseline) | Severity | V7.2 Upgrade Implemented |
|---|---|---|
| Generic `(0.22, 1, 0.36, 1)` curve across all controls | Medium | Replaced with calibrated `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, and `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` |
| `box-shadow` animated in `landing.css` hover transitions | High (Perf) | Stripped `box-shadow` from all `transition` declarations; compositor-only `transform`, `opacity`, and `border-color` |
| Ungated `:hover { transform: translateY(-2px) }` triggered sticky hover on touch screens | Medium | Wrapped lift transforms in `@media (hover: hover) and (pointer: fine)` |
| Subtle `0.98` button press only on partial set of buttons | Low | Unified `scale(0.97)` at `130ms` across `.btn`, `.ai-pill`, `.nav-tab`, `.inspector-tab`, `.mobile-nav-btn`, `.icon-btn`, and SEO buttons |
| `#toast` and `#sidebar-backdrop` used `[hidden]` toggling (instant teleport) | High (Interrupt) | Migrated both to `data-visible="true|false"` transitions with `pointer-events: none` when hidden |
| Closing mobile sidebar occluded `#sidebar-open-btn` during slide-out (caught in Preview QA) | Medium (Interrupt) | Added `.studio-sidebar:not(.open) { pointer-events: none; }` under `@media (max-width: 980px)` |

---

## 3. Hero Entry Choreography (`choreograph`)

| Step | Element | Delay | Duration | Movement | Easing |
|---:|---|---:|---:|---|---|
| 1 | `.cinema-eyebrow` | `0ms` | `380ms` | `translateY(10px) -> 0`, `opacity 0 -> 1` | `--ease-out` |
| 2 | `.cinema-hero h1` | `65ms` | `460ms` | `translateY(14px) -> 0`, `opacity 0 -> 1` | `--ease-out` |
| 3 | `.cinema-sub` | `115ms` | `440ms` | `translateY(12px) -> 0`, `opacity 0 -> 1` | `--ease-out` |
| 4 | `.cinema-actions` | `155ms` | `420ms` | `translateY(10px) -> 0`, `opacity 0 -> 1` | `--ease-out` |

**What Doesn't Move:** `.site-header` navbar, `.cinema-hero-stage` video/poster frame, and `.cinema-bg-video` remain anchored from frame 0 so there is zero competing motion and zero delayed LCP paint (`animation-fill-mode: backwards`, non-blocking).  
**Reduced Motion:** Under `@media (prefers-reduced-motion: reduce)`, all `@keyframes` resolve to pure `120ms` opacity fade with `0px` translation.

---

## 4. GPU & Main-Thread Animation Performance (`animation-performance`)

- **Zero Layout-Thrashing Properties Animated:** Verified across `design-tokens.css`, `landing.css`, `styles.css`, and `generate_seo_pages.mjs` — zero `transition`/`@keyframes` on `width`, `height`, `top`, `left`, `margin`, `padding`, or `box-shadow`.
- **Direct Compositor Writes During Drag:** `initMobileDrawerGesture()` sets `data-swiping="true"` (disabling CSS transition during active drag), writes `sidebar.style.transform = translate3d(${x}px, 0, 0)` and `backdrop.style.opacity` directly inside `pointermove`, and clears inline transforms cleanly on `pointerup`/`pointercancel` so CSS `--t-drawer` owns the release deceleration.
- **Backdrop Filter Budget:** Replaced heavy full-viewport blur risk with opaque fallbacks under `@media (prefers-reduced-transparency: reduce)` and kept `backdrop-filter` strictly off actively decoding `<video>` layers.
- **Video Concurrency Preserved:** Existing device-tier video scheduler (`1` concurrent video on mobile, `2` on laptop/Intel UHD, `3` on desktop) and `pauseWithoutReset` remain completely intact.

---

## 5. Direct Manipulation Gesture Spec (`gestures`)

Implemented in `frontend/src/main.ts` (`initMobileDrawerGesture()`):

| Parameter | Value | Rationale |
|---|---|---|
| Input API | `PointerEvent` (`pointerdown`/`move`/`up`/`cancel`) + `setPointerCapture` | Unified touch/stylus/trackpad handling without passive-scroll conflict |
| Axis Lock Threshold | `10px` (`dx > dy` horizontal lock; vertical scroll yields cleanly) | Prevents accidental drawer dismissal while vertically scrolling project list |
| Multi-touch Guard | Tracks single `activePointerId`; aborts on secondary pointer | Prevents jumping coordinates during pinch/two-finger gestures |
| Rubber-Band Resistance | `deltaX * 0.18` when dragging right past `0px` | Physical Apple-style over-pull boundary cue without dead wall feel |
| Backdrop Coupling | `opacity = clamp(1 + translateX / drawerWidth, 0, 1)` | Continuous spatial feedback connecting drawer depth to underlying workspace |
| Dismissal Rule | `velocityX < -0.22 px/ms` OR `Math.abs(translateX) > drawerWidth * 0.38` | Allows effortless short flicks and predictable slow drags |
| Keyboard / Focus Hygiene | `Escape` closes drawer cleanly and restores focus to `#sidebar-open-btn` | Full keyboard/assistive parity |

---

## 6. Interrupt-UI Verification (`interrupt-ui`)

Tested via live Playwright browser stress sequence on `http://127.0.0.1:4173/studio/`:

| Interaction Tested | Stress Sequence | Result | Notes |
|---|---|---|---|
| AI Engine modal (`#open-provider-modal-btn`) | Rapid open/close ×4 without waiting for transitions | **PASS** | Final state closed, `0` stuck dialogs/backdrops; `Glossary & Settings` tab responded immediately |
| Account modal (`#account-sidebar-btn`) | Rapid open/close ×3 | **PASS** | Final state closed, `0` stuck backdrops; `Exports` tab responded immediately |
| Studio theme toggle (`#theme-toggle`) | Rapid toggle ×4 | **PASS** | Cleanly settled on Dark (`html[data-theme]=null`, `aria-pressed="true"`) with synced `theme-color` |
| Mobile drawer (`#sidebar-open-btn` / `#sidebar-close-btn` at `390×844`) | Open + rapid toggle ×3 | **PASS** | Final state closed (`aria-expanded="false"`, backdrop hidden); added `.studio-sidebar:not(.open) { pointer-events: none; }` after preview QA caught mid-slide-out logo occlusion over `#sidebar-open-btn` |
| Native `<dialog>` backdrop clicks | Hidden dialogs | **PASS** | `dialog:not([open]) { pointer-events: none; }` prevents phantom click traps |

---

## 7. Layout Shift (`fix-layout-shift`) & Extreme Content (`break-ui`) Guards

### Anti-CLS Protections
| Element | Risk | V7.2 Protection |
|---|---|---|
| `.cinema-hero` on `/` | Mobile address-bar resize jumps under `dvh` | Switched to `min-height: min(92svh, 860px)` |
| `#health-pill` on `/studio/` | Async `/v1/health` resolution shifting sidebar | Reserved `min-block-size: 38px` flex container |
| `.pricing-status-strip` on `/pricing/` | Dynamic checkout/waitlist status injection | Reserved `min-height: 40px` |
| `#copy-english-btn` on `/studio/` | Label change `"Copy"` ↔ `"Copied!"` shifting neighbors | Reserved `min-inline-size: 88px` |
| Counters, badges, timestamps | Proportional font width jitter during updates | `font-variant-numeric: tabular-nums` |

### Break-UI Resilience
| Edge Case | V7.2 Protection | Preview QA Verification |
|---|---|---|
| Ultra-narrow phones (`360×800`, `390×844`) | Stacked `.options-2col` to `1fr` at `@media (max-width: 420px)` after Preview QA caught `'Spoken Language / Dial...'` and `'YouTube Clean (YouTu...'` clipping | `0px` horizontal overflow across `360px`, `390px`, `430px`, and `1366px` |
| Long text inside pill controls | Replaced fixed `30px`/`32px` circles on `.stage-play-btn` and `.reel-ctrl-btn` with flexible pills (`min-width` + padding) + `max-width: calc(100% - 120px)` on `.reel-badge` | Fixed preview QA overlaps between `'Pause'` / `'00:00'` and `'Muted'` / `.reel-badge` |
| Long filenames / emails / mixed Arabic+English strings | `min-width: 0; overflow-wrap: anywhere; unicode-bidi: plaintext` on `.editor-title-block`, `.project-card-top > :first-child`, `.acc-cloud-project-row > :first-child` + `flex-shrink: 0` on badges/icons | Zero layout blowout or badge squishing |

---

## 8. Honesty Boundary (`mobile-native`)

Browser DevTools/Playwright viewport emulation (`360×800`, `390×844`, `430×932`) verified DOM geometry, overflow, contrast, rapid toggle interruptibility, and CSS touch rules. **Physical hardware verification on the Samsung Galaxy A24 (4 GB RAM)** — including real finger feel of the 1:1 rubber-band swipe gesture, Android IME keyboard resize (`interactive-widget=resizes-content`), and native Android APK WebView/Media3 performance — remains an explicit physical-device check and is **not** claimed as hardware-verified here.
