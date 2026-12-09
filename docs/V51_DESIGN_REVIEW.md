# Bayan Studio v5.1 — Reference Research & Visual Design Review

**Reference Platforms Audited Live at `1440×900` (December 9, 2026):**
`https://captions.ai/`, `https://www.veed.io/`, `https://www.descript.com/`, `https://www.opus.pro/`, `https://runway.com/`.

---

## 1. Cross-Platform Inspiration Matrix

| Platform | (1) What Works Visually | (2) Why It Works | (3) Adapted to Bayan Studio (Original) | (4) Explicitly NOT Copied |
|---|---|---|---|---|
| **Captions.ai** | Editorial serif display headline + frosted floating pill navbar + immediate 9:16 vertical style strip with bottom scrims. | Balances creative taste with zero-friction output preview. | `Instrument Serif` + `Plus Jakarta Sans` pairing, frosted floating pill navbar, vertical 9:16 caption demo cards with bottom gradient scrims. | Hiding the editor behind an empty upload box; floating navbar overlapping tall cards mid-scroll. |
| **VEED** | Peeking horizontal video demo strip anchoring the bottom edge of the hero + crisp hover sound toggles. | Pulls eyes smoothly into real caption style specimens above the fold. | 5-demo peeking video reel dock at the bottom of the hero viewport + individual Unmute/Mute controls per demo. | Blank prompt bar with no sample preview; hiding video motion until click. |
| **Descript** | Signature non-black dark studio polarity + bright embedded transcript workspace + 5-stage workflow tabs. | Proves the actual product mechanism within seconds. | Signature Midnight Obsidian (`#0A0D14`) + Warm Ivory + Burnished Gold polarity + interactive Before/After transcript editor & 5-stage pipeline tabs. | Floating assistant boxes overlapping editor controls across smaller viewports. |
| **OpusClip** | Tabbed interactive video showcase container swapping demos cleanly in place. | Demonstrates breadth across multiple formats without page clutter. | Featured Cinema Spotlight Stage synced with 5 clickable demo cards + Cinema Lightbox `<dialog>`. | Pure `#000` growth-hacked sticky bottom upload bar competing with page storytelling. |
| **Runway** | High-contrast full-width cinematic `<video>` hero with calibrated dark scrim + disciplined macro grid rhythm. | Delivers immediate theatrical gravity while keeping white typography effortlessly legible. | Genuine 3-scene looping cinema video hero with radial/vertical obsidian scrim + varied section compositions (Spotlight -> Asymmetric Gallery -> Interactive Studio -> Bento -> Rail -> Split Privacy). | Overcrowded 7-link enterprise header with promo bar. |

---

## 2. Visual Review of Live Bayan Studio v5.1 (`https://bayan-studio.pages.dev/`)

- **Before (v5.0):** Solid atmospheric CSS radial gradient hero with static mock showcase below; generic Arabic letter badge logo; uniform 4×2 feature cards.
- **After (v5.1 — Live Verified Screenshots):**
  - **Cinematic Video Hero (`1440×900`):** Genuine moving Damascus/studio/grading-suite cinema loop plays seamlessly behind the dark obsidian scrim; the new Dual-Track Playhead `B` brand mark and `Bayan STUDIO` lockup anchor the floating frosted navbar; the 5-demo quick reel dock sits crisply above the fold with zero clipping.
  - **Video Showreel (`#showreel`):** `"One Studio. Every Language. Endless Possibilities."` opens with the large 16:9 Featured Cinema Stage (`ARABIC MSA → ENGLISH · Documentary Serif`), paired live Arabic RTL / English transcript card, and an asymmetric 4-column multi-video gallery (three tall `9:16` cards beside two stacked `16:9` cards) with per-card sound toggles and a full-focus `<dialog>` lightbox.
  - **Theme Polarity & Studio Continuity:** Switching Light/Dark mode cleanly swaps `bayan-icon-dark.svg` ↔ `bayan-icon-light.svg` across both `/` and `/studio/`; `/studio/` remains distraction-free with zero marketing video clutter and houses `"About Bayan Studio v5.1.0"` inside Settings.
  - **Responsive Audit (All 6 Viewports):** Verified `0px` horizontal overflow (`bodyXAfterWheel = 0`, `htmlXAfterWheel = 0`) across `1920×1080`, `1440×900`, `1366×768`, `768×1024`, `390×844`, and `360×800`, with accessible `<dialog>` mobile drawer verified at `390×844`.
