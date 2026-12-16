# Bayan Studio — Project State

**Last Updated:** 2026-12-16  
**Current Live Production Web / API Release:** `v8.1.1` Web UI & PWA (`Pen-Drawn Workflow Line + Step 2 Fix + 360px Zero-Overflow`) + `v8.1.0` Worker API (`Bangla (বাংলা) Translation & Independent Caption Background`)  
**Latest Published Native Binaries Release:** `v8.1.1` (`https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.1.1` — Windows x64 `.exe` + Lean Signed Android Media3 `.apk` / `.aab`, `versionCode 811`; all prior `v4.0.0`–`v8.1.0` releases preserved intact)  
**Canonical Design System & Taste Guide:** See `DESIGN.md` at repository root before modifying any UI, color token, motion curve, or mobile layout.  
**Permanent Cross-Platform & GitHub Sync Rule:** Every user-facing Bayan Studio change ships across Web, Android, and Windows under one unified version via `scripts/build-release-candidates.ps1`, and every approved change is committed and pushed to `ShuvoRahmanShuv/bayan-studio` using the repo-local isolated `GH_CONFIG_DIR` (`~/.bayan-studio-signing/gh-shuv`) without touching global Git or `ShamimRahmanSam`'s configuration.

---

## 1. Verified Live Production State & Architecture (2026-12-15)

- **Public Website & SEO Pages:** `https://bayan-studio.pages.dev/` (16 crawlable static HTML pages unified onto the V8 Cinema Subtitle Lab design system — `seo.css?v=80`, Warm Carbon `#161513` / Warm Archival Linen `#F7F4EE` / Cinema Cue Vermilion `#EC6A45` & `#B5381A`, `32/32` WCAG AA pairs verified via `contrast.mjs`, flush 56px editorial header, 10 coordinated signature motion effects in `signature-motion.ts`, updated `/changelog/` through `V8.1`, `/404.html`, `/robots.txt` blocking `/studio/`, `/sitemap.xml`, IndexNow key).
- **Web Studio App:** `https://bayan-studio.pages.dev/studio/` (`v8.1 Studio`, `noindex, nofollow`, PWA shell `bayan-studio-shell-v8.1`, Any-Language → **Bangla (`বাংলা`, `bn-BD`)** & English translation, dedicated independent **Caption Background** controls with tight text-wrapping box, per-caption override, Apply to All & Undo/Redo, stage-first Cinema Drop Zone + docked 4-select Command Console, 1:1 PointerEvent swipe-to-dismiss mobile drawer, Guest Mode 15 chunks/day + Optional Free Account 30 min/month, Multi-AI ASR/MT selector, inline `0.01 s` timing & single-segment AI re-translation, opt-in cloud subtitle sync).
- **Cloudflare Worker API (`v8.1.0`):** `https://bayan-studio-api.bayan-studio.workers.dev/`
  - Live Worker Version ID: `f401924e-5b7e-452f-9dd3-37597ebe4296`
  - Remote D1 Database: `bayan-studio-db` (`6e1d860e-20ef-4376-81b7-d05528acaadd`) — Migrations `0001_v6_init.sql` + additive `0002_v7_accounts_billing_analytics.sql` applied cleanly (all prior `jobs` and `saved_projects` rows preserved).
  - Active Providers: Groq primary ASR/MT (`qwen/qwen3.8-27b` / `openai/gpt-oss-120b` for Bangla & multilingual), Cloudflare Workers AI ZDR failover (`@cf/meta/llama-3.3-70b-instruct-fp8-fast` / `mistral-small-3.1-24b-instruct` for Bangla; `llama-4-scout` for English), opt-in consent-gated Google Gemini Free and OpenRouter Free (translation-only); zero paid fallbacks.
- **GitHub Native Release (`v8.1.1`, latest; `v4.0.0`–`v8.1.0` preserved):** `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v8.1.1` (`BayanStudio-Setup.exe`, lean signed `BayanStudio-Android.apk`, `BayanStudio-Android.aab`, `SHA256SUMS.txt`).

### Completed in V6.3 Reliability & V7 Public Growth
- **Reproducible Multilingual & Timing QA (`docs/V63_ACCURACY_AND_RELIABILITY_QA.md`):** 10-fixture Edge Neural TTS ASR benchmark (MSA Technical/Historical, Egyptian, Gulf, Levantine, Moroccan, Arabic–English code-switch, Bengali, Urdu, Persian), separate 5-cue + 6-term scholarly glossary translation benchmark, and 92.09 s multi-chunk boundary timing audit (19 segments, 0 overlaps, 0 invalid timestamps).
- **Caption Correction & Timing Fixes:** Resolved the `step="0.05"` decimal timestamp save bug (`step="0.01"`), added word-timing preservation/rescaling (`preserveOrRescaleWordTimings`), manual-edit preservation on re-runs (`mergePreservingManualEdits`), inline single-segment AI re-translation (`POST /v1/translate-segments`), and project rename/duplicate controls.
- **Optional Accounts, Opt-In Cloud Sync & Fair-Use Quotas:** PBKDF2-SHA256 (100k iterations) + opaque hashed sessions, DB-driven `plan_configs` + `account_usage`, strict `user_id`-scoped cloud subtitle sync (`<=256 KB`, opt-in only, zero video upload), self-service JSON data export, and cascading permanent account deletion.
- **Monetization & Analytics Readiness:** Paddle Billing HMAC-SHA256 webhook verification + idempotency (`docs/V7_MONETIZATION_AND_COST_MODEL.md`, `checkout_live: false`), privacy-safe funnel analytics (`POST /v1/events`), live feedback queue (`POST /v1/feedback`), and secret-gated aggregate owner metrics (`GET /v1/admin/overview`).
- **SEO, AEO & GEO Foundation:** 15 generated static public pages (`frontend/scripts/generate_seo_pages.mjs`), honest capability/privacy copy, structured JSON-LD with zero fabricated ratings/reviews, `docs/V7_SEO_AEO_GEO_VALIDATION.md`, and `docs/V7_LAUNCH_PLAYBOOK.md`.
- **V7.2 Apple Design Skills & Signature Motion Upgrade:** Installed 14 project-level skills under `.agents/skills/` (`apple-design-hig` from `dickwu/apple-design-skill` + 13 requested `emilkowalski/skills`), encoded canonical design/taste guardrails in `DESIGN.md`, resolved 2 Light Mode WCAG AA contrast misses (`contrast.mjs`), upgraded motion/gesture/interruptibility/mobile-native/anti-CLS/break-UI craft across `/`, 15 SEO pages, and `/studio/`, and documented full audits in `docs/V7_2_APPLE_DESIGN_REVIEW.md`, `docs/V7_2_ANIMATION_REVIEW.md`, and `docs/V7_2_FINAL_VISUAL_QA.md`.
- **V8.0 Full Creative Redesign & Cross-Platform Release (`v8.0.0`, LIVE):** Installed `unslop`, `reanimate`, and `motionmaxxing` into `.agents/skills/`; replaced generic dark-SaaS layout with "Cinema Subtitle Lab" (Warm Carbon `#161513`, Warm Archival Linen `#F7F4EE`, Cinema Cue Vermilion `#EC6A45`/`#B5381A`, `32/32` WCAG AA pairs passing `contrast.mjs`); built 10 coordinated signature motion experiences (`frontend/src/signature-motion.ts`); redesigned Homepage, NLE Studio workstation, Pricing, and all 15 SEO pages (`seo.css?v=80`); created repeatable cross-platform pipeline (`scripts/build-release-candidates.ps1`); promoted production to `https://bayan-studio.pages.dev/`, pushed `main` + tag `v8.0.0` to `ShuvoRahmanShuv/bayan-studio`, and published GitHub Release `v8.0.0` (`docs/V8_0_UNSLOP_DESIGN_DIRECTION.md`, `docs/V8_0_VISUAL_QA_REPORT.md`).
- **V8.1.0 Bangla Translation & Independent Caption Background (`v8.1.0`, `versionCode 810` — LIVE):**
  - Fixed the root cause of Bangla returning English (`Auto` previously routed to `@cf/meta/llama-4-scout-17b-16e-instruct` which returned English without script validation; `@cf/meta/m2m100-1.2b` hallucinated on Arabic→Bangla; English glossary leaked into Bangla; Retry overwrote target with home `"en"`). Implemented strict Bengali Unicode validation (`validateTranslatedOutput`), Bangladeshi standard Bangla (`bn`/`bn-BD`, UI `Bangla (বাংলা)`) routing via Groq `qwen/qwen3.8-27b` → Cloudflare ZDR `@cf/meta/llama-3.3-70b-instruct-fp8-fast` / `mistral-small-3.1-24b-instruct` + opt-in Gemini / OpenRouter, zero-PII diagnostic logs, and editor target-language switcher/persistence. Verified 8/8 real-audio E2E tests (`ar→bn`, Cloudflare ZDR strict `ar→bn`, `auto→bn`, `en→bn`, `ur→bn`, `fa→bn`, `bn→en`, `ar→en`) + `hi→bn`.
  - Built a dedicated, strictly independent **Caption Background** control section (Enable/Disable toggle, Color `#000000`, canonical Opacity `0..100%` default `60%`, X/Y Padding `14×7`, Corner Radius `8px`, 5 quick presets, All Captions vs Per-Caption Override + Apply to All, Undo/Redo, mobile quick access) with tight text-wrapping bounding boxes synchronized across Editor Preview (`overlay.ts`), Browser WebCodecs/Canvas MP4 burn-in (`videoBurnIn.ts`), Android Media3 (`BayanSubtitleOverlay.java`), Python FFmpeg/libass (`ass_renderer.py`), and ASS/VTT sidecars. Verified 17/17 Playwright headless Chrome desktop (`1440×900`) & mobile (`390×844`) + FFmpeg extracted MP4 frame visual checks + 12/12 Python backend `pytest`.
- **V8.1.1 Homepage Pen-Drawn Workflow Line & Step 2 Interaction Fix (`v8.1.1`, `versionCode 811` — LIVE):** Replaced the obscured CSS workflow rail with a continuous viewport-triggered `pathLength="1"` SVG pen-stroke line (`#pipeline-connector-svg`, horizontal beneath all 5 stages on desktop, vertical spine on mobile, moving pen-tip highlight, active-stage trace, `prefers-reduced-motion` support), fixed Step 2 (`Speech recognition`) ID mismatch (`transcribe` vs `asr`) + ARIA tablist/keyboard navigation, eliminated a `13px` mobile header overflow at `360px`, and verified 52/52 Playwright checks across `1366×768`, `1440×900`, `360×800`, `390×844`, and `430×932`.

### Remaining Owner Action Items / External Blockers
1. **Physical Android Device Acceptance:** Install `BayanStudio-Android.apk` (`v8.1.1`, `versionCode 811`) on your physical Samsung Galaxy A24 (4 GB RAM) and test 30 s and 3 min clips with Bangla translation and Caption Background Media3 export.
3. **Search Console & IndexNow Submission:** Register `https://bayan-studio.pages.dev/` in Google Search Console and Bing Webmaster Tools, submit `/sitemap.xml`, and ping IndexNow using `bayanstudio7v0indexnowkey20261211.txt`.
4. **Optional Secrets (Owner Terminal Only):** Set `ADMIN_DASHBOARD_KEY` (to inspect aggregate `/v1/admin/overview`), optional transactional email provider for password-reset emails (currently reset requests store hashed tokens safely without sending email), and `PADDLE_WEBHOOK_SECRET` when ready for Paddle Sandbox/Production verification.
5. **Optional Future Native Refresh:** Sync V7 frontend into Windows `.exe` / Android `.apk` only after physical Galaxy A24 acceptance.

---

## 2. Social Media Launch Campaign (`campaign/launch-v6.2/`)

**Positioning:** *Bayan Studio — Let Every Voice Be Understood.*

### Completed Deliverables
- **Live Product Captures:** 9 genuine `1440×900` dark-mode screenshots + live browser-exported `live_exported_bilingual.mp4` (`campaign/launch-v6.2/captures/`).
- **Editable Motion & Graphic Project:** Remotion 4 + TypeScript project with locally bundled Bayan Studio fonts (`Instrument Serif`, `Plus Jakarta Sans`, `IBM Plex Mono`, `Noto Naskh Arabic`), vector logo mark, and mastered 48 kHz audio script (`campaign/launch-v6.2/studio-remotion/`).
- **Finished Launch Videos (Broadcast QC Passed — `yuv420p`, `bt709`, TV range, `-16.5 LUFS`, `-1.5 dBFS`, 0 black/freeze defects):**
  - LinkedIn 16:9 Master (`1920×1080`, 30fps, 42.05s, `14.57 MB`): `campaign/launch-v6.2/exports/video/Bayan_Studio_v6.2_Launch_LinkedIn_16x9.mp4`
  - Facebook 9:16 Vertical Master (`1080×1920`, 30fps, 42.05s, `12.86 MB`, purpose-reframed with sidebar-offset viewport & mobile safe zones): `campaign/launch-v6.2/exports/video/Bayan_Studio_v6.2_Launch_Facebook_9x16.mp4`
- **Finished Launch Graphics, Carousel & Thumbnails:**
  - LinkedIn Launch Hero (`1600×900`): `campaign/launch-v6.2/exports/graphics/Bayan_Studio_v6.2_LinkedIn_Hero_1600x900.png`
  - LinkedIn 5-Slide Editorial Carousel (`1080×1350` PNGs + 5-page PDF): `campaign/launch-v6.2/exports/graphics/Bayan_Studio_v6.2_LinkedIn_Carousel.pdf` & `campaign/launch-v6.2/exports/graphics/carousel/01_cover.png`–`05_platforms_cta.png`
  - Facebook 4:5 Launch Graphic (`1080×1350`): `campaign/launch-v6.2/exports/graphics/Bayan_Studio_v6.2_Facebook_Launch_1080x1350.png`
  - Video Thumbnails (`16:9` & `9:16`): `campaign/launch-v6.2/exports/thumbnails/Bayan_Studio_v6.2_Thumbnail_16x9.png` & `Bayan_Studio_v6.2_Thumbnail_9x16.png`
- **Platform Copy:** `campaign/launch-v6.2/copy/linkedin_post.md` & `campaign/launch-v6.2/copy/facebook_post.md`.
- **Provenance & Licensing:** `campaign/launch-v6.2/SOURCES_AND_LICENSES.json`.

### Publication Status
- **LinkedIn Personal Profile (`Shuvo Rahman Shuv`):** **PUBLISHED LIVE** — Attached `Bayan_Studio_v6.2_Launch_LinkedIn_16x9.mp4` + custom thumbnail `Bayan_Studio_v6.2_Thumbnail_16x9.png`.
  - Live URL: `https://www.linkedin.com/feed/update/urn:li:activity:7536483487013322752/`
- **Facebook Personal Profile (`Shuvo Rahman Shuv`):** **PUBLISHED LIVE** — Attached `Bayan_Studio_v6.2_Launch_Facebook_9x16.mp4` (passed Facebook copyright check cleanly).
  - Live URL: `https://www.facebook.com/reel/2067051567332104` (Share link: `https://www.facebook.com/share/r/19vHEcFeiy/`)
