# Bayan Studio — Design System & Taste (`DESIGN.md`)

**Version:** `V7.2` (Editorial Broadcast Studio + Apple HIG Rigor + Fluid Motion Craft)  
**Scope:** Homepage (`/`), 15 public SEO & pricing pages (`/pricing/`, `/arabic-video-subtitles/`, etc.), and Web/PWA Studio (`/studio/`).  
**Identity Guardrail:** Bayan Studio is an **Editorial Broadcast Studio** (obsidian, archival ivory paper, and burnished gold). We apply Apple Human Interface Guidelines discipline and Emil Kowalski's web-adapted fluid motion standards without imitating Apple branding, Apple logos, SF Symbols, or Apple-only fonts.

---

## 1. Visual Direction & Surfaces

### Dark Mode — "Broadcast Obsidian" (Default)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` (`--obsidian-canvas`) | `#080a0f` | Page matte canvas & `<meta name="theme-color">` |
| `--bg-surface` (`--obsidian-surface`) | `#10131b` | Primary cards, sidebar, modals |
| `--bg-elevated` (`--obsidian-elevated`) | `#161b26` | Interactive inputs, inset pills, secondary panels |
| `--bg-subtle` (`--obsidian-subtle`) | `#1d2433` | Hover wells, progress tracks |
| `--stage-matte` | `#040609` | Dedicated video preview viewport matte |

### Light Mode — "Archival Studio Paper"
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` (`--ivory-canvas`) | `#faf9f6` | Warm archival canvas & `<meta name="theme-color">` |
| `--bg-surface` (`--ivory-surface`) | `#ffffff` | Primary cards, sidebar, modals |
| `--bg-elevated` (`--ivory-elevated`) | `#f3f1ec` | Inset chips, pill wells, secondary panels |
| `--bg-subtle` (`--ivory-subtle`) | `#e9e5dc` | Hover fills & subtle dividers |

**Rule:** `theme.ts` must keep `<meta name="color-scheme">` and `<meta name="theme-color">` (`#080A0F` dark / `#FAF9F6` light) synchronized on every theme toggle so mobile Safari/Chrome browser chrome never flashes mismatched bars.

---

## 2. Color & Verified WCAG AA Contrast

All foreground/background pairs are verified via `.agents/skills/apple-design-hig/scripts/contrast.mjs` (`>= 4.5:1` minimum for normal text):

| Mode | Token | Hex | Background | Measured Ratio | Status |
|---|---|---|---|---:|---|
| Dark | `--ink-dark-1` | `#f5f6f8` | `#080a0f` / `#161b26` | `18.31:1` / `15.93:1` | PASS |
| Dark | `--ink-dark-2` | `#b4bdce` | `#080a0f` / `#161b26` | `10.48:1` / `9.12:1` | PASS |
| Dark | `--ink-dark-3` | `#8590a6` | `#080a0f` / `#10131b` / `#161b26` | `6.16:1` / `5.78:1` / `5.36:1` | PASS |
| Dark | `--gold-dark` | `#e3be62` | `#080a0f` / `#161b26` | `11.13:1` / `9.69:1` | PASS |
| Dark | `--ok` / `--warn` / `--danger` | `#34d399` / `#fbbf24` / `#f87171` | `#080a0f` | `10.30:1` / `11.86:1` / `7.16:1` | PASS |
| Light | `--ink-light-1` | `#11141a` | `#faf9f6` / `#ffffff` / `#f3f1ec` | `17.51:1` / `18.44:1` / `16.34:1` | PASS |
| Light | `--ink-light-2` | `#495264` | `#faf9f6` / `#f3f1ec` | `7.46:1` / `6.96:1` | PASS |
| Light | `--ink-light-3` | `#556072` | `#faf9f6` / `#ffffff` / `#f3f1ec` | `6.04:1` / `6.36:1` / `5.63:1` | PASS (V7.2 fix from `#646f82`) |
| Light | `--gold-light` | `#8a610d` | `#faf9f6` / `#ffffff` / `#f3f1ec` | `5.25:1` / `5.53:1` / `4.90:1` | PASS (V7.2 fix from `#986d14`) |
| Light | `--ok` / `--warn` / `--danger` | `#137953` / `#9a5b06` / `#b91c1c` | `#faf9f6` | `5.13:1` / `5.15:1` / `6.15:1` | PASS |

**Accessibility Overrides (Mandatory in `design-tokens.css` & `seo.css`):**
- `@media (prefers-contrast: more)`: strengthen border alpha to `0.34–0.56` and deepen/brighten muted text tokens.
- `@media (prefers-reduced-transparency: reduce)`: disable `backdrop-filter` and replace translucent pills/headers with opaque `--bg-surface` / `#080a0f`.

---

## 3. Typography & Multilingual RTL Discipline

- **Display:** `"Instrument Serif", "Newsreader", Georgia, serif` (editorial headings only; tight `-0.025em` tracking).
- **UI / Body:** `"Plus Jakarta Sans", "IBM Plex Sans", system-ui, sans-serif`.
- **Arabic / Urdu / Persian (RTL):** `"Noto Naskh Arabic", Tahoma, serif` with optical size compensation (`font-size: 1.08em; line-height: 1.65`) and `unicode-bidi: plaintext` on user-supplied filenames, titles, and captions so mixed Arabic/English strings never scramble punctuation.
- **Bengali:** `"Noto Sans Bengali", "Nirmala UI", sans-serif`.
- **Timecodes & Counters:** `"IBM Plex Mono", ui-monospace, monospace` paired with `font-variant-numeric: tabular-nums` on every badge, counter, timestamp, and quota bar so digits never jitter horizontally.

---

## 4. Motion System (Fluid, Interruptible, Compositor-Only)

### Calibrated Curves & Durations (`frontend/src/design-tokens.css`)
| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Entrances, modals, toasts, hover states, UI state changes |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | Elements already on screen sliding to a new position |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | iOS-calibrated slide-over mobile drawer & sheets |
| `--t-press` | `130ms var(--ease-out)` | Active press scale (`transform: scale(0.97)`) on buttons/tabs/pills |
| `--t-fast` | `160ms var(--ease-out)` | Color/border/micro-feedback transitions |
| `--t-med` | `240ms var(--ease-out)` | Dialogs, toasts, non-drawer transitions |
| `--t-drawer` | `420ms var(--ease-drawer)` | Mobile sidebar open/close & swipe release snap |

### Non-Negotiable Motion Rules
1. **GPU-Compositor Only:** Only animate `transform`, `opacity`, and `clip-path` (plus lightweight color/border transitions). Never animate `box-shadow`, `width`, `height`, `top`, `left`, or `filter: blur()`.
2. **Interruptibility First:** Never rely on bare `[hidden]` toggles for animated overlays or toasts. Use `data-visible="true|false"` with `opacity`/`transform` transitions and `pointer-events: none` when hidden or closing (including `.studio-sidebar:not(.open)` on mobile) so rapid mid-flight clicks always win immediately without locking the UI.
3. **1:1 Direct Manipulation:** The mobile Studio sidebar implements `PointerEvent` drag (`initMobileDrawerGesture`) with `10px` horizontal axis lock, `setPointerCapture`, direct `transform: translateX(...)` writes (`data-swiping` strips transition during drag), Apple rubber-band resistance (`0.18` damping past `0px`), linked backdrop opacity, multi-touch guard, and velocity (`vx < -0.22 px/ms`) or `> 38%` distance dismissal.
4. **Hover Discipline:** Gate translate/lift hover transforms behind `@media (hover: hover) and (pointer: fine)` so touch devices never suffer sticky hover states.
5. **Hero Entry Choreography:** Non-blocking one-shot CSS wave (`0ms` eyebrow → `65ms` H1 → `115ms` subtitle → `155ms` CTAs, `12px` rise, `animation-fill-mode: backwards`) while navbar, demo stage, and background video stay completely stationary.
6. **Reduced Motion (`prefers-reduced-motion: reduce`):** Replace spatial movement with gentle `120ms` opacity crossfades and disable continuous loops (`animation: none`). Never freeze functional state updates.
7. **Zero Motion Budget for High-Frequency Studio Controls:** Caption editor rows, timeline playhead scrub, timecode inputs, and inline transcript editing stay instant (`0ms` transition) to preserve NLE responsiveness.

---

## 5. Mobile-Native, Anti-CLS & Break-UI Rules

- **Viewport & Keyboard:** Marketing hero uses `min-height: min(92svh, 860px)` (never `dvh` on full-bleed hero to prevent mobile address-bar jitter). Studio sets `interactive-widget=resizes-content` + `overscroll-behavior: none` on `.studio-body` and `overscroll-behavior: contain` on inner scrollable lists.
- **Touch Floor:** `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation` on buttons/links/inputs, `user-select: none` on buttons/tabs/pills, `font-size: max(16px, 1rem)` on coarse-pointer inputs (prevents iOS auto-zoom), and `min-block-size: 44px` on coarse-pointer controls.
- **Responsive Narrow Phones (`<= 420px`):** Stack `.options-2col` to `1fr` below `420px` so dialect labels and style presets (`YouTube Clean (YouTube)`) never truncate on `360px` and `390px` screens while `430px–600px` retains compact 2-column layout.
- **Anti-CLS Reservations:** Reserve `min-block-size: 38px` on `#health-pill`, `min-height: 40px` on `.pricing-status-strip`, and `min-inline-size: 88px` on `#copy-english-btn` so async API/copy feedback never shifts neighboring elements.
- **Break-UI Guards:** Every text container in flex/grid cards uses `min-width: 0; overflow-wrap: anywhere; unicode-bidi: plaintext`; status badges and icon buttons carry `flex-shrink: 0`; pill controls (`.stage-play-btn`, `.reel-ctrl-btn`) use `min-width` + horizontal padding (`border-radius: var(--radius-pill)`) instead of fixed circular pixel widths when holding text labels.
- **Generative AI Transparency (HIG):** Display a concise review cue (`.ai-review-hint`) inside the Caption Editor workspace reminding users that AI transcripts and translations should be verified before export, and explicitly distinguish local video processing from opt-in Cloud AI audio routing.

---

## 6. Learned Taste — Rejected Patterns (Do Not Reintroduce)

| Rejected Pattern | Why It Failed in Bayan Studio | V7.2 Standard Replacement |
|---|---|---|
| Fixed `30–32px` circular widths on text-labeled buttons (`.stage-play-btn`, `.reel-ctrl-btn`) | Text labels (`Pause`, `Muted`) overflowed circular bounds and collided with adjacent cue pills/badges in Preview QA | Pill sizing (`min-width` + padding + `white-space: nowrap`) + `max-width` guard on `.reel-badge` |
| Leaving `pointer-events: auto` on closing mobile drawer | Mid-slide-out logo briefly occluded `#sidebar-open-btn` during rapid reopen | `.studio-sidebar:not(.open) { pointer-events: none; }` under `@media (max-width: 980px)` |
| 2-column upload `<select>` grid on `360px–390px` screens | Clipped `'Spoken Language / Dialect'` and `'YouTube Clean (YouTube)'` on 4 GB Android screen widths | Stack `.options-2col` to `1fr` at `@media (max-width: 420px)` |
| Light-mode muted `#646f82` and gold `#986d14` | Measured `4.50:1` (fail) and `4.40:1` (fail) in `contrast.mjs` | `#556072` (`5.63:1–6.36:1`) and `#8a610d` (`4.90:1–5.53:1`) |
| `transition: box-shadow` on cards and buttons | Non-composited paint cost on Intel UHD 620 / 4 GB Android | Compositor-only `transform`, `opacity`, and `border-color` |
| Generic ease curve `(0.22, 1, 0.36, 1)` & sluggish `0.98` active tap | Felt slightly muddy compared to native iOS/macOS spring deceleration | `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `scale(0.97)` at `130ms` |
| `[hidden]` teleport on toasts & drawer backdrops | Non-interruptible snap/flash on rapid triggers | `data-visible="true|false"` CSS transition + `pointer-events: none` |
| `min-height: dvh` on marketing hero | Mobile browser bar collapse/expand causes vertical jump | `min-height: min(92svh, 860px)` |
| Hardcoded decorative blur / glow / purple gradients | Dilutes editorial broadcast identity and burns mobile GPU | Quiet obsidian/ivory surfaces, crisp 1px borders, burnished gold reserved for active focus |
