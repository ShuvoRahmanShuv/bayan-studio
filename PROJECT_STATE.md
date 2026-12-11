# Bayan Studio — Project State

**Last Updated:** 2026-12-11  
**Current Web / API Release:** `v7.1.0` Web UI (`v7.0.0` Worker API — V6.3 Reliability + V7 Public Growth + V7.1 Premium UI/UX Overhaul)  
**Latest Native Binaries Release:** `v6.2.0` (Windows x64 `.exe` + Android Media3 `.apk` / `.aab` — preserved intact)

---

## 1. Verified Live Production State & Architecture (2026-12-11)

- **Public Website & SEO Pages:** `https://bayan-studio.pages.dev/` (16 crawlable static HTML pages unified onto the V7.1 design system with shared floating pill navbar, `Instrument Serif` + `Plus Jakarta Sans` + `IBM Plex Mono` + `Noto Naskh Arabic`, synced light/dark `color-scheme` toggles, above-the-fold 4-tier `/pricing/` grid with Monthly/Annual switch, `/404.html`, `/robots.txt` blocking `/studio/`, `/sitemap.xml`, IndexNow key).
- **Web Studio App:** `https://bayan-studio.pages.dev/studio/` (`v7.1 Multi-AI Studio`, `noindex, nofollow`, stage-first composer, purpose-built mobile bottom navigation bar verified at `360px`/`390px`/`430px` with zero horizontal overflow, dark/light theme parity, Guest Mode 15 chunks/day + Optional Free Account 30 min/month, Multi-AI ASR/MT selector, inline `0.01 s` timing & single-segment AI re-translation, project rename/duplicate, opt-in cloud subtitle sync).
- **Cloudflare Worker API (`v7.0.0`):** `https://bayan-studio-api.bayan-studio.workers.dev/`
  - Live Worker Version ID: `6130154b-32e8-45e3-b5f4-826e96ca40a1`
  - Remote D1 Database: `bayan-studio-db` (`6e1d860e-20ef-4376-81b7-d05528acaadd`) — Migrations `0001_v6_init.sql` + additive `0002_v7_accounts_billing_analytics.sql` applied cleanly (all prior V6 `jobs` and `saved_projects` rows preserved).
  - Active Providers: Groq primary ASR/MT, Cloudflare Workers AI ZDR failover, opt-in consent-gated Google Gemini Free and OpenRouter Free (translation-only); zero paid fallbacks.
- **GitHub Native Release (`v6.2.0`, preserved):** `https://github.com/ShuvoRahmanShuv/bayan-studio/releases/tag/v6.2.0` (`BayanStudio-Setup.exe`, `BayanStudio-Android.apk`, `BayanStudio-Android.aab`, `SHA256SUMS.txt`).

### Completed in V6.3 Reliability & V7 Public Growth
- **Reproducible Multilingual & Timing QA (`docs/V63_ACCURACY_AND_RELIABILITY_QA.md`):** 10-fixture Edge Neural TTS ASR benchmark (MSA Technical/Historical, Egyptian, Gulf, Levantine, Moroccan, Arabic–English code-switch, Bengali, Urdu, Persian), separate 5-cue + 6-term scholarly glossary translation benchmark, and 92.09 s multi-chunk boundary timing audit (19 segments, 0 overlaps, 0 invalid timestamps).
- **Caption Correction & Timing Fixes:** Resolved the `step="0.05"` decimal timestamp save bug (`step="0.01"`), added word-timing preservation/rescaling (`preserveOrRescaleWordTimings`), manual-edit preservation on re-runs (`mergePreservingManualEdits`), inline single-segment AI re-translation (`POST /v1/translate-segments`), and project rename/duplicate controls.
- **Optional Accounts, Opt-In Cloud Sync & Fair-Use Quotas:** PBKDF2-SHA256 (100k iterations) + opaque hashed sessions, DB-driven `plan_configs` + `account_usage`, strict `user_id`-scoped cloud subtitle sync (`<=256 KB`, opt-in only, zero video upload), self-service JSON data export, and cascading permanent account deletion.
- **Monetization & Analytics Readiness:** Paddle Billing HMAC-SHA256 webhook verification + idempotency (`docs/V7_MONETIZATION_AND_COST_MODEL.md`, `checkout_live: false`), privacy-safe funnel analytics (`POST /v1/events`), live feedback queue (`POST /v1/feedback`), and secret-gated aggregate owner metrics (`GET /v1/admin/overview`).
- **SEO, AEO & GEO Foundation:** 15 generated static public pages (`frontend/scripts/generate_seo_pages.mjs`), honest capability/privacy copy, structured JSON-LD with zero fabricated ratings/reviews, `docs/V7_SEO_AEO_GEO_VALIDATION.md`, and `docs/V7_LAUNCH_PLAYBOOK.md`.

### Remaining Owner Action Items / External Blockers
1. **Git Push Approval:** Local `main` contains V6.3/V7 commits under repo-local `ShuvoRahmanShuv` awaiting explicit authorization before `git push`.
2. **Physical Android Device Acceptance:** Test `BayanStudio-Android.apk` on your physical Samsung Galaxy A24 (4 GB RAM) with 30 s and 3 min clips.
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
