# Bayan Studio — SEO & Organic Discovery Baseline Report

**Baseline Date:** 2026-12-18  
**Live Production Host Audited:** `https://bayan-studio.pages.dev/`  
**Repository:** `https://github.com/ShuvoRahmanShuv/bayan-studio`

---

## 1. Measured Indexing & Brand Discovery Baseline (Honest Status)

> **Important Disclosure:** Authenticated owner sessions for **Google Search Console (GSC)** and **Bing Webmaster Tools** are not accessible from this workspace. Per our verification rules, we do **not** claim Google Search Console ownership is verified and we never fabricate impressions, clicks, CTR, or ranking positions.

| Signal | Measured Baseline (`2026-12-18`) | Evidence Source |
| --- | --- | --- |
| `site:bayan-studio.pages.dev` (public search check) | **0 indexed pages returned** | Live web search query |
| `"Bayan Studio"` branded search | **0 results for Bayan Studio app**; SERP dominated by competing unrelated entities (`bayaanai.com`, `Al Bayan Studio` UAE photography, `bayanmutair.com`, Islamic YouTube channels) | Live web search query |
| `"Bayan Studio" video captions OR subtitle translator` | **0 indexed URLs**; AI search defaults to mainstream competitors (`veed.io`, `kapwing.com`, `maestra.ai`) | Live web search query |
| Google Search Console verification (`google-site-verification`) | **Not configured / Pending owner setup** | Audited live HTML + repository |
| Bing Webmaster Tools (`msvalidate.01`) | **Not configured / Pending owner setup** | Audited live HTML + repository |
| IndexNow key file (`bayanstudio7v0indexnowkey20261211.txt`) | **Hosted on live site (`HTTP 200`), not yet submitted** | Live HTTP check |
| Search impressions, clicks, CTR, avg position | **Not yet measurable (awaiting GSC verification)** | Pending GSC |
| Referring domains / external backlinks | **Near-zero public followable links** (GitHub links carry `rel="nofollow"`; personal LinkedIn/Facebook launch posts only) | Verified distribution history |
| Valid sitemap URLs (Pre-initiative → Preview Candidate) | `16` URLs → **`27` public URLs** (0 noindex, 0 errors) | Live crawl + `validate_seo.mjs` |
| Broken internal homepage links (Pre-initiative → Preview Candidate) | **`5` live HTTP 404s** → **`0` broken links** (+ `301` redirects) | Live Googlebot crawl + `validate_seo.mjs` |
| Orphaned sitemap pages not linked from `/` | **`13 / 15` orphaned** → **`0` orphaned** (all hubs linked from `/`) | Live Googlebot crawl |

---

## 2. Root Causes Explaining Why Bayan Studio Was Invisible on Google

1. **No Search Engine Property Registration:** Neither Google Search Console nor Bing Webmaster Tools has been verified or fed `https://bayan-studio.pages.dev/sitemap.xml`. For a brand-new `.pages.dev` subdomain with almost no external followed backlinks, Google has zero crawl signal telling it the site exists.
2. **Five Live HTTP 404 Internal Links on the Homepage (`/`):** The live `v8.2.0` homepage linked directly to 5 non-existent paths (`/arabic-video-subtitles/`, `/egyptian-arabic-subtitles/`, `/bengali-to-english-subtitles/`, `/urdu-to-english-subtitles/`, `/local-mp4-subtitle-burn-in/`), while leaving **13 of 15** real sitemap pages unlinked from `/`.
3. **Brand Entity Collision:** The standalone name `"Bayan Studio"` already belongs to established UAE photography studios, a design agency, and a competing Hinglish caption site (`bayaanai.com`). Homepage JSON-LD previously lacked `Organization`, `WebSite`, `sameAs`, and `VideoObject` disambiguation.
4. **Shared Subdomain Trust Ceiling (`.pages.dev`):** Hosting on `bayan-studio.pages.dev` works cleanly technically (zero Cloudflare bot challenge on Googlebot/Bingbot), but lacks the brand recall, external link trust, and DNS-level Search Console domain verification of an owned custom domain.
5. **Missing High-Intent & Bangla Destinations:** Key user intents surfaced directly by Google Autocomplete — `bangla subtitle generator`, `video to text converter bangla`, `video subtitle translator`, `video caption generator`, and native Bangladeshi Bangla queries (`ভিডিওতে অটো সাবটাইটেল`, `বাংলা সাবটাইটেল`) — had no dedicated landing pages.
6. **Live UI Version & Privacy Mismatch:** Live `/studio/` served `v8.1.0` with blanket Zero-Data-Retention phrasing while `/` served `v8.2` with provider-specific routing disclosure (fixed in the preview candidate).

---

## 3. Exact Owner Verification Checklist — Google Search Console & Bing Webmaster Tools

> **Why URL-Prefix + HTML Verification:** Cloudflare's shared `pages.dev` root domain does not let you create DNS `TXT` records on `bayan-studio.pages.dev`. Use **URL-prefix verification** with either the **HTML meta tag** (recommended, persistent across builds) or **HTML file upload** (`frontend/public/`). Once you migrate to a custom domain (e.g., `bayanstudio.app`), switch to a **Domain property** via Cloudflare DNS TXT.

### A. Google Search Console (`https://search.google.com/search-console`)
1. Sign in with your Google account and click **Add property** → choose **URL prefix** → enter exactly `https://bayan-studio.pages.dev/`.
2. Under verification methods, choose **HTML tag** (looks like `<meta name="google-site-verification" content="..." />`) — or **HTML file** (`googleXXXXXXXX.html`).
3. Paste the meta tag into the reserved comment slot inside `frontend/index.html` (line 10) — or place the HTML file into `frontend/public/` — rebuild, deploy production, and click **Verify** in GSC.
4. Open **Indexing → Sitemaps** → submit `https://bayan-studio.pages.dev/sitemap.xml`.
5. Use **URL Inspection → Request Indexing** on the first 8 priority URLs in order:
   1. `https://bayan-studio.pages.dev/`
   2. `https://bayan-studio.pages.dev/bn/`
   3. `https://bayan-studio.pages.dev/arabic-to-english-subtitles/`
   4. `https://bayan-studio.pages.dev/bangla-video-subtitle-generator/`
   5. `https://bayan-studio.pages.dev/english-to-bangla-subtitles/`
   6. `https://bayan-studio.pages.dev/video-subtitle-translator/`
   7. `https://bayan-studio.pages.dev/video-caption-generator/`
   8. `https://bayan-studio.pages.dev/arabic-dialect-transcription/`
6. After 7–14 days, record exact GSC statuses (`Indexed`, `Crawled — currently not indexed`, `Discovered — currently not indexed`, etc.) in `docs/SEO_MONTHLY_GROWTH_REPORT.md`.

### B. Bing Webmaster Tools (`https://www.bing.com/webmasters/`) & IndexNow
1. Sign in to Bing Webmaster Tools → **Import from Google Search Console** (fastest once GSC is verified) OR add `https://bayan-studio.pages.dev/` manually via `<meta name="msvalidate.01" content="..." />`.
2. Submit `https://bayan-studio.pages.dev/sitemap.xml`.
3. **IndexNow Submission (for Bing, Yandex, Seznam, Naver — does NOT affect Google):** After promoting this update to production, submit all 27 live URLs in one HTTPS POST to `https://api.indexnow.org/IndexNow` using the already-hosted key `bayanstudio7v0indexnowkey20261211` (`https://bayan-studio.pages.dev/bayanstudio7v0indexnowkey20261211.txt`).

---

## 4. Privacy-Safe Organic Funnel Measurement (Implemented)

Bayan Studio tracks the complete organic user journey using first-party D1 `product_events` (`POST /v1/events`) with **zero PII, zero cookies, zero video names, and zero transcript text**:

1. **Organic Impression & Click:** Measured in Google Search Console & Bing Webmaster Tools.
2. **Organic Landing Visit (`homepage_visit`):** Fired on `/` and all 26 static public pages with sanitized `{ page_path, ref_host, channel }` (`organic_search`, `ai_search`, `referral_social`, `referral`, `direct`, or `utm_*`).
3. **Studio Launch Conversion (`studio_launch`):** Reads `sessionStorage` entry attribution (`entry_page`, `channel`, `ref_host`) when a visitor enters `/studio/`.
4. **Activation & Retention Events:** `project_created` → `transcription_completed` / `translation_completed` → `mp4_exported` → `account_registered` → `return_visit`.
5. **Owner Reporting:** Inspect aggregate counts anytime via secret-gated `GET /v1/admin/overview` (once `ADMIN_DASHBOARD_KEY` is set in Worker secrets).
