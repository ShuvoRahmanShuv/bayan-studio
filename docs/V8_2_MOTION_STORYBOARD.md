# Bayan Studio v8.2 — Full-Page Motion System & Choreography Storyboard

**Branch:** `feat/v8.2-full-motion-experience`  
**Candidate Version:** `v8.2.0` (`versionCode 820`)  
**Design World:** Cinema Subtitle Lab (Warm Carbon `#161513` · Warm Archival Linen `#F7F4EE` · Cinema Cue Vermilion `#EC6A45` / `#B5381A`)  
**Zero New Dependencies:** Pure CSS, SVG (`pathLength="1"`), WAAPI (`Element.animate`), Canvas 2D, `IntersectionObserver`, and `ResizeObserver`.

---

## 1. Motion Token System

| Token | Value | Purpose |
| --- | --- | --- |
| `--dur-micro` | `140ms` | Tactile press, focus ring, icon rotation |
| `--dur-ui` | `240ms` | Hover lift, tab state, pill switch |
| `--dur-panel` | `380ms` | FAQ accordion expansion, before/after wipe, specimen swap |
| `--dur-reveal` | `620ms` | Masked headline lines, aperture clip-path, card choreography |
| `--dur-draw` | `860ms` | Heading brush stroke, closing flourish SVG path |
| `--dur-pen` | `1480ms` | Continuous 5-stage SVG workflow pen line & hybrid privacy diagram |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Primary editorial deceleration |
| `--ease-curtain` | `cubic-bezier(0.16, 1, 0.3, 1)` | 35mm cinema aperture clip-path reveals |
| `--ease-spring` | `cubic-bezier(0.34, 1.45, 0.64, 1)` | Tactile billing switch & click momentum rebound |

- **Stagger Cadence:** `38ms` navbar items · `55ms` filmstrip/ledger/footer columns · `70ms` hero headline lines & pricing cards · `85ms` architecture items.
- **Scroll Triggers:** One-shot `IntersectionObserver` (`threshold: 0.16–0.22`) with immediate `unobserve()` so tiny scroll adjustments never re-trigger animations. Natural browser scrolling is never hijacked.
- **Reduced Motion & Mobile Policy:** `@media (prefers-reduced-motion: reduce)` immediately shows all completed SVG strokes, reveals, and static layouts with zero motion. Mobile (`<= 860px`) adapts geometry (vertical SVG workflow spine, compact hybrid privacy flow, reduced particle count, zero continuous cursor-tracking overhead, `0 px` horizontal overflow down to `360px`).

---

## 2. Section-by-Section Motion Storyboard (Hero → Footer)

| # | Section | Transition & Motion Pattern | Interactive Micro-Interactions |
| --- | --- | --- | --- |
| **0** | **Opening & Navbar** | Instant non-blocking matte glow settle + staggered nav arrival (`38ms`) + scroll-elevated frosted header + 2px Vermilion scroll-progress playhead | Animated link underline sweep, tactile theme icon rotation, magnetic desktop `Open Studio` CTA |
| **1** | **Hero (`#hero`)** | 3-line baseline-masked typography reveal (`70ms` stagger) + 35mm aperture `clip-path` cinema stage reveal + gentle desktop scroll parallax | Particle waveform assembly (`Wave / العربية / বাংলা / Cues`), liquid cursor raw-signal lens, 3D product flip to multi-track timeline |
| **2** | **Five Transparent Stages (`#pipeline`)** | **Preserved & enhanced:** Warm Linen color-flood + heading pen brushstroke + continuous `pathLength="1"` SVG pen-drawn connector (horizontal desktop / vertical mobile) + moving pen-tip highlight + sequential stage arrival + inspector panel reveal | All 5 stages interactive (including verified Step 2 `transcribe`), active vermilion ink trace along curve, smooth stage crossfade, full keyboard tablist navigation |
| **3** | **Screening Room (`#showreel`)** | Horizontal header mask reveal + cinema shutter clip-path on main stage + inline-end notes slide + horizontal 5-reel filmstrip cascade | Optical film-grain dissolve on reel switch, specimen cue text crossfade, lightbox dialog |
| **4** | **Interactive Caption Monitor (`#interactive-studio`)** | Depth scale-settle (`data-flythrough`) + vertical cue-sheet clip cascade | **2px Vermilion A/B Curtain Wipe** on Before/After toggle, animated style-preset transition, live waveform sync |
| **5** | **Multilingual Languages (`#languages`)** | **Interactive RTL/LTR Script Assembly Stage** (Arabic RTL, Bangla LTR, Urdu RTL, Persian RTL, English LTR) + bidirectional ledger row reveal (RTL specimens enter from right, LTR from left) + hairline rule draw | One-tap script switcher animating live directional clip reveal and real bilingual cue preview |
| **6** | **Privacy & AI Workflow (`#features` / `#privacy`)** | **Animated SVG Hybrid Data-Boundary Diagram** (`pathLength="1"` local sandbox loop vs consented outbound mono-audio signal path) + opposite split-curtain columns | Interactive `Cloud AI (ZDR)` vs `Desktop Local Offline` mode switch showing exact outbound path disconnection |
| **7** | **Pricing (`#pricing`)** | Staggered perspective card rise (`70ms`) + top cue accent on hover | Sliding spring-eased Monthly/Annual pill indicator + animated price-figure roll (`$9 → $7`, `$24 → $19`) |
| **8** | **FAQ & Final CTA (`#faq`, `#closing-cta`)** | Smooth WAAPI height/opacity accordion + **Closing Aperture CTA Band** with pen-drawn SVG closing flourish (`pathLength="1"`) | Rotating `+`/`×` hairline accordion icon, magnetic primary `Open Bayan Studio` CTA, platform download links |
| **9** | **Footer (`footer.site-footer`)** | Center-out hairline divider draw (`scaleX`) + restrained 4-column staggered editorial arrival | Subtle underline hover states, clean calm finish |
