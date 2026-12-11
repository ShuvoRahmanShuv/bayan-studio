# Bayan Studio V7 — Practical Public Launch, Distribution & Rollback Playbook

**Last Updated:** 2026-12-11

---

## 1. Existing Campaign Foundation (Preserved)

Your published V6.2 launch assets in `campaign/launch-v6.2/` remain intact and already give Bayan Studio real distribution momentum:
- **LinkedIn 16:9 Launch Video:** `https://www.linkedin.com/feed/update/urn:li:activity:7536483487013322752/`
- **Facebook 9:16 Launch Reel:** `https://www.facebook.com/reel/2067051567332104`
- **Reusable Collateral:** 5-slide LinkedIn PDF carousel, `1600×900` hero graphic, `1080×1350` vertical card, and 9 authentic product screenshots.

---

## 2. Targeted Organic Growth Channels (Zero Paid Ad Spend)

1. **Publish the Original V6.3 Dialect Benchmark (Highest SEO + Community Leverage):**
   - Share `/guides/arabic-dialect-ai-benchmark-2026/` as a transparent engineering write-up on Hacker News (`Show HN`), Reddit (`r/LocalLLaMA`, `r/Arabic`, `r/videoediting` where self-promotion rules permit), and LinkedIn.
   - Lead with concrete measured trade-offs (e.g., Whisper Large-v3 halving Levantine WER vs Turbo, Cloudflare Llama 4 Scout winning Moroccan Darija translation semantics, opt-in Gemini Transcribe beating Whisper on Bengali, and honest code-switching limits) rather than sales pitches.
2. **Islamic Educational & Documentary Video Creators:**
   - Directly pitch creators producing Arabic-to-English historical/biographical shorts and lectures (where scholarly terminology, Hijri dates like `661 AH`, and stacked Arabic RTL + English captions are daily pain points).
   - Send them straight to `/arabic-to-english-subtitles/` or `/studio/` (Guest Mode works in 30 seconds with zero registration).
3. **Bangladeshi & South Asian Creator Communities:**
   - Share `/bengali-urdu-persian-subtitles/` with Bengali/Urdu podcast and short-form video editors, highlighting the script-safe Urdu mode and opt-in Gemini Bangla workflow plus low-RAM Android support.
4. **In-Product Waitlist & Feedback Loop:**
   - `/pricing/` links directly to `/contact/` (`category = "pricing"`) so high-usage creators can request early Creator/Pro seats before Paddle live checkout opens.
   - Review aggregate funnel counts (`homepage_visit` → `studio_launch` → `project_created` → `mp4_exported` → `account_registered`) once you set your private `ADMIN_DASHBOARD_KEY` Worker secret and query `GET /v1/admin/overview`.

---

## 3. Beta Onboarding & Weekly Cadence

- **Week 1 (Search Indexing & Smoke Feedback):** Submit `sitemap.xml` to Google Search Console + Bing Webmaster Tools, ping IndexNow, complete physical Samsung Galaxy A24 APK test, and invite 10–15 target creators to test Guest Mode + Free Accounts.
- **Week 2 (Real-World Dialect Collection):** Use `/contact/` bug/accuracy reports to add real-world noisy Arabic dialect clips to the V6.3 benchmark suite (with speaker consent) and tune glossary defaults.
- **Week 3 (Custom Domain & Paddle Verification):** If demand validates paid tiers (50+ active weekly creators or repeated quota hits), register a dedicated domain (e.g. `bayanstudio.app`), attach it to Cloudflare Pages + Workers, add a formal `/terms/` refund policy page, and submit for Paddle Billing production approval.

---

## 4. Exact Zero-Downtime Rollback Procedures

All V7 database changes are strictly **additive** (`0002_v7_accounts_billing_analytics.sql` creates new tables without modifying or dropping existing V6 `jobs`, `daily_usage`, or `saved_projects` tables).

### Roll Back Frontend (Cloudflare Pages)
1. Open Cloudflare Dashboard → **Workers & Pages** → `bayan-studio` → **Deployments**.
2. Click the three-dot menu on the prior V6.3 Pages deployment → **Rollback to this deployment** (takes effect globally in seconds).
3. Alternatively via CLI, re-deploy a prior commit's built `frontend/dist` with:
   ```powershell
   npx --prefix worker wrangler pages deploy frontend/dist --project-name bayan-studio --branch main
   ```

### Roll Back Backend API (Cloudflare Worker)
1. List recent deployed versions:
   ```powershell
   npx --prefix worker wrangler versions list
   ```
2. Roll back immediately to the previous V6.3 Worker version ID:
   ```powershell
   npx --prefix worker wrangler rollback <PREVIOUS_VERSION_ID>
   ```
   Existing V6 tables (`jobs`, `daily_usage`, `saved_projects`) remain completely compatible with the V6.3 Worker even with the additive V7 D1 tables present.

### Disable Paid Checkout Instantly (Emergency Kill Switch)
- Paid checkout is already disabled (`checkout_live: false`, `active_for_checkout = 0`). Once live, setting `PADDLE_ENVIRONMENT="sandbox"` or updating `plan_configs SET active_for_checkout = 0` immediately disables new paid checkouts without affecting existing users.
