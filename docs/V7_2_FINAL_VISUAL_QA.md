# Bayan Studio V7.2 — Final Visual, Motion & Production QA Report

**Date:** 2026-12-11  
**Local Release Commit:** `e907948` (`feat(v7.2): Apple HIG & signature motion, gesture, contrast, and mobile-native upgrade`)  
**Live Production URL:** `https://bayan-studio.pages.dev/`  
**Cloudflare Pages Deployment (V7.2):** `https://b0f97a16.bayan-studio.pages.dev` (`exit 0`)  
**Preserved Rollback Deployment (V7.1):** `https://54a7e4d7.bayan-studio.pages.dev` (commit `6dd3c35`)  
**Worker API (Unchanged):** `https://bayan-studio-api.bayan-studio.workers.dev/` (`v7.0.0`, Version ID `6130154b-32e8-45e3-b5f4-826e96ca40a1`)  
**Preserved Native Binaries:** GitHub Release `v6.2.0` (`BayanStudio-Setup.exe`, `BayanStudio-Android.apk`, `BayanStudio-Android.aab`, `SHA256SUMS.txt`)

---

## 1. Two-Stage QA Summary (Pre-Deploy Local Preview → Post-Deploy Live Production)

### Stage A — Pre-Deploy Local Preview QA (`http://127.0.0.1:4173/`)
- **Tooling:** Headless Chromium via Playwright (`V7.2 Pre-Deploy Browser QA Reviewer`) against `vite preview --port 4173` BEFORE touching Cloudflare Pages.
- **Passed Immediately:**
  - All 26 V7.2 Light & Dark WCAG 2.1 pairs verified via `.agents/skills/apple-design-hig/scripts/contrast.mjs --min 4.5` (`0` failures; Light `--ink-light-3` `#556072` = `5.63:1–6.36:1`; Light `--gold-light` `#8a610d` = `4.90:1–5.53:1`).
  - `0` console errors across `/`, `/pricing/`, and `/studio/`.
  - All 4 Interrupt-UI rapid toggle stress sequences (`#open-provider-modal-btn` ×4, `#account-sidebar-btn` ×3, `#theme-toggle` ×4, mobile drawer ×3) passed with zero stuck overlays or pointer trapping.
  - Zero horizontal overflow across `1366×768`, `430×932`, `390×844` steady state, and `360×800`.
- **Three Real Polish Defects Caught Before Production Deploy & Fixed Immediately:**
  1. **Homepage Interactive Preview (`landing.css`):** Fixed `32px` circle width on `.stage-play-btn` caused `"Pause"` to overlap the `'00:00'` cue pill → converted to flexible pill (`min-width: 64px; padding: 0 0.72rem; border-radius: var(--radius-pill)`).
  2. **Homepage Demo Gallery (`landing.css`):** Fixed `30px` circle width on `.reel-ctrl-btn` caused `"Muted"` to collide with `.reel-badge` at `~768px` → converted to flexible pill + `max-width: calc(100% - 120px)` ellipsis guard on `.reel-badge`.
  3. **Studio Mobile (`styles.css`):** Two-column `.options-2col` clipped `'Spoken Language / Dial...'` and `'YouTube Clean (YouTu...'` at `360px`/`390px`, and closing `.studio-sidebar` momentarily occluded `#sidebar-open-btn` during slide-out → stacked `.options-2col` to `1fr` at `@media (max-width: 420px)` and added `.studio-sidebar:not(.open) { pointer-events: none; }` under `@media (max-width: 980px)`.

---

### Stage B — Live Production Verification (`https://bayan-studio.pages.dev/`)

#### Live HTTPS Endpoint Verification
| Endpoint | HTTP Status | Size | Verified V7.2 Markers |
|---|---:|---:|---|
| `https://bayan-studio.pages.dev/` | `200` | `61,701 B` | `v7.2` |
| `https://bayan-studio.pages.dev/studio/` | `200` | `70,497 B` | `v7.2` |
| `https://bayan-studio.pages.dev/pricing/` | `200` | `22,203 B` | `seo.css?v=72` |
| `https://bayan-studio.pages.dev/seo.css?v=72` | `200` | `17,095 B` | `#556072`, `#8a610d` |
| `https://bayan-studio.pages.dev/sw.js` | `200` | `4,727 B` | `bayan-studio-shell-v7.3` |
| `https://bayan-studio.pages.dev/robots.txt` | `200` | `113 B` | Clean disallow `/studio/` |
| `https://bayan-studio-api.bayan-studio.workers.dev/v1/health` | `200` | `2,505 B` | `"version":"7.0.0"` |

#### Live Browser Matrix (`https://bayan-studio.pages.dev/`)
| Route | Viewport | Theme | Verified Outcome | Console Errors | HTTP >= 400 |
|---|---|---|---|---:|---:|
| `/` | `1366×768` | Dark | **PASS** — `Bayan Studio v7.2` footer; `#demo-play-btn` (`Pause`) has `12px` clearance before `00:00` cue pill (`0px` overlap) | `0` | `0` |
| `/` | `768×1024` | Dark | **PASS** — All 5 Demo Gallery cards have `0px` overlap (`~12.8px` gap) between `.reel-badge` and `Muted` control | `0` | `0` |
| `/pricing/` | `1366×768` | Light | **PASS** — `seo.css?v=72` HTTP `200`; all 4 cards aligned on 1 row (`y≈312–313.5px`), `0px` horizontal overflow, high-contrast V7.2 muted/gold ink | `0` | `0` |
| `/studio/` | `1366×768` | Dark | **PASS** — `v7.2 Multi-AI Studio`; live Worker `/v1/health`, `/v1/providers`, `/v1/plans`, `/v1/auth/me` all HTTP `200`; `0px` overflow | `0` | `0` |
| `/studio/` | `390×844` | Dark | **PASS** — All 4 upload selects stacked cleanly in 1 column (`width=315.75px`) with full `'Spoken Language / Dialect'` and `'YouTube Clean (YouTube)'` visibility; rapid mid-slide-out drawer reopen succeeded at `x=-230.98px` without pointer blocking; `0px` overflow | `0` | `0` |

*Note:* Lazy-loaded showcase media (`/media/demo1-arabic-doc.mp4?v=511`) logged 2 expected browser `net::ERR_ABORTED` range-request aborts during scroll/pause switching; zero HTTP `>= 400` responses occurred across the entire live session.

---

## 2. Host-Verified Visual Evidence

- **Pre-Deploy Mobile Studio (`390×844`, before narrow-phone select stack fix):** `C:/Users/HP/.gemini/antigravity/brain/ea97a623-16b9-4c78-93a2-e332b6112825/browser_evidence/cc7f3ec0-a6f7-4d5f-a80a-c418a1a0f924/final_step_61.png`
- **Live Production Mobile Studio (`390×844`, after V7.2 polish deploy `b0f97a16`):** `C:/Users/HP/.gemini/antigravity/brain/ea97a623-16b9-4c78-93a2-e332b6112825/browser_evidence/bd31510a-30d9-4cdb-ab33-63c98d96217d/final_step_29.png`

---

## 3. Rollback Procedure & Remaining Physical Checks

- **Instant Cloudflare Pages Rollback:** Previous V7.1 deployment `54a7e4d7` (`https://54a7e4d7.bayan-studio.pages.dev`) remains intact on Cloudflare Pages and can be re-promoted in one click from the Cloudflare Pages dashboard or via `wrangler pages deployment`.
- **Unverified Hardware Scope (Honest Boundary):** All mobile checks above were executed in desktop Chromium viewport emulation (`360×800`, `390×844`, `430×932`, `768×1024`). Real touch ergonomics (1:1 rubber-band drawer drag feel, Android soft keyboard `interactive-widget=resizes-content` resize, and native Media3 APK performance on the physical **Samsung Galaxy A24, 4 GB RAM**) still require hands-on owner testing on the physical device.
- **Git Push Gate:** V7.2 commits live on local `main` under repo-local `ShuvoRahmanShuv` and have **not** been pushed to GitHub (`origin`) pending explicit owner approval.
