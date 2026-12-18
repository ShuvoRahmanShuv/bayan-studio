# Bayan Studio — Technical SEO Audit & Custom Domain Migration Plan

**Audit Date:** 2026-12-18  
**Audited Live Host:** `https://bayan-studio.pages.dev/`  
**Validated Candidate Build:** `frontend/dist` (`27` public URLs, `0` validator errors, `0` warnings)

---

## 1. Live Technical Crawl Findings & Fixes Implemented

| Technical Check | Live Baseline (`2026-12-18`) | Fix Implemented in Preview Candidate | Status |
| --- | --- | --- | --- |
| **Homepage Internal Links (`HTTP 404`)** | **FAIL** — 5 broken `404` links on `/` (`/arabic-video-subtitles/`, `/egyptian-arabic-subtitles/`, `/bengali-to-english-subtitles/`, `/urdu-to-english-subtitles/`, `/local-mp4-subtitle-burn-in/`) | Replaced all homepage nav/drawer/footer links with canonical live URLs + added `301` redirects in `frontend/public/_redirects` | **Fixed & Verified** |
| **Internal Link Graph / Orphan Pages** | **FAIL** — 13 of 15 sitemap URLs unlinked from `/` | Rebuilt homepage navigation & 4-column footer linking all major commercial hubs, `/bn/`, `/guides/`, `/languages/`, `/pricing/`, `/privacy/`, `/docs/`, `/changelog/`, `/contact/` | **Fixed & Verified** |
| **Public HTML Caching (`_headers`)** | **WARN** — `/` and `/index.html` served `Cache-Control: no-cache, no-store, must-revalidate` | Updated public pages (`/`, `/index.html`, `/bn/*`, `/guides/*`) to `public, max-age=300, must-revalidate`; kept `no-store` + `X-Robots-Tag: noindex, nofollow` strictly on `/studio*` and `no-store` on `/sw.js` | **Fixed & Verified** |
| **Bot Access (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`)** | **PASS** — All returned `HTTP 200` (63,148 B) with zero Cloudflare CAPTCHA/bot challenge | Added explicit crawler sections in `robots.txt` (`Allow: /`, `Disallow: /studio/`, `Sitemap: https://bayan-studio.pages.dev/sitemap.xml`) | **Verified** |
| **Initial HTML / No-JS Crawlability** | **PASS on static pages**, weak internal discovery from `/` | All 27 public pages render complete `<title>`, `<meta description>`, single `<h1>`, body text, tables, real product stills, internal links, canonical, and JSON-LD in raw HTML without requiring JS | **Verified** |
| **Title & Meta Description Lengths** | **WARN** — Multiple titles `75–92` chars and descriptions `170–253` chars | Standardized all 27 public pages to unique titles (`≤64` decoded chars) and descriptions (`≤165` chars) | **Fixed & Verified** |
| **Structured Data (`JSON-LD`)** | **PARTIAL** — Homepage had bare `SoftwareApplication` only | Upgraded `/` to full factual `@graph` (`Organization` with `sameAs`, `WebSite`, `SoftwareApplication`, and `VideoObject` using `ffprobe`-measured `PT12S` duration for `demo1-arabic-doc.mp4`). Zero fabricated ratings/reviews | **Fixed & Verified** |
| **Internationalization (`hreflang`)** | **MISSING** | Added reciprocal `hreflang="en"`, `hreflang="bn-BD"`, and `x-default` links between `/` and `/bn/`, plus `/bn/` alternates on Bangla landing pages | **Fixed & Verified** |
| **Version & Privacy Consistency** | **FAIL on live** — Live `/studio/` displayed `v8.1.0` & blanket ZDR while `/` showed `v8.2` | Local `frontend/studio/index.html`, `main.ts`, `browserBackend.ts`, `index.html`, and all 26 SEO pages unified on `v8.2.0` + honest provider-specific retention wording; enforced by `validate_seo.mjs` | **Fixed & Verified** |
| **Automated Build Gate** | **MISSING** | Created `frontend/scripts/validate_seo.mjs` wired directly into `npm run build` (`0` warnings, `0` errors across all 27 public pages) | **Implemented & Verified** |

---

## 2. Automated Build-Time Validator Coverage (`frontend/scripts/validate_seo.mjs`)

Runs automatically on every `npm run build` (`tsc --noEmit && vite build && node scripts/generate_seo_pages.mjs && node scripts/validate_seo.mjs`) and exits non-zero if any of the following fail:
- Missing or duplicate `<title>` or `<meta name="description">`, or excessive SERP truncation length
- Missing or multiple `<h1>` tags on any public indexable page
- Missing or non-canonical `<link rel="canonical">`
- Any public HTML page missing from `sitemap.xml` OR any `noindex` page (`/studio/`, `/404.html`) accidentally included in `sitemap.xml`
- Any broken internal `<a href="/...">` link not backed by a file in `dist/` or an explicit rule in `_redirects`
- Any missing local `<img src="/...">` or `<video poster="/...">` asset, or any `<img>` missing `alt`
- Malformed JSON-LD, invalid `@context`, or prohibited fabricated `aggregateRating`/`review` fields
- Missing `Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`, `Disallow: /studio/`, or `Sitemap:` directives in `robots.txt`
- Version mismatch between `frontend/package.json`, `dist/index.html`, and `dist/studio/index.html`

---

## 3. Custom Branded Domain Evaluation (Measured RDAP + DNS NS Results)

Probed live on **2026-12-18** via official RDAP endpoints (`rdap.verisign.com`, `rdap.org`) and Cloudflare DoH (`cloudflare-dns.com` NS queries). **Zero domains purchased or migrated** without explicit owner authorization.

| Candidate Domain | RDAP Result | Active NS Records | Estimated Annual Cost (Cloudflare Registrar / Wholesale) | Strategic Assessment |
| --- | --- | :---: | --- | --- |
| `bayanstudio.com` | **Registered** (`GoDaddy.com, LLC`) | Yes | N/A (taken) | Unavailable unless aftermarket purchase |
| `usebayan.com` | **Registered** (`HOSTINGER operations, UAB`) | Yes | N/A (taken) | Unavailable |
| `getbayan.com` | **Registered** (Verisign RDAP 200) | Yes | N/A (taken) | Unavailable |
| `trybayan.com` | **Registered** (Verisign RDAP 200) | Yes | N/A (taken) | Unavailable |
| `bayan.studio` | **Registered** (RDAP 200) | Yes | N/A (taken) | Unavailable |
| `bayanstudio.org` | **Registered** (RDAP 200) | Yes | N/A (taken) | Unavailable |
| **`bayanstudio.app`** | **Unregistered (RDAP 404)** | **No** | **~$14–$15/yr** (~1,700–1,850 BDT/yr) | **Top Recommendation #1:** Exact brand match, HSTS HTTPS-enforced TLD, ideal for Web/PWA/Android/Windows software |
| **`bayancaptions.com`** | **Unregistered (Verisign RDAP 404)** | **No** | **~$10.44/yr** (~1,280 BDT/yr) | **Top Recommendation #2:** Lowest-cost `.com`, exact brand + primary category keyword, avoids UAE `Al Bayan Studio` ambiguity |
| `bayanstudio.net` | **Unregistered (Verisign RDAP 404)** | **No** | ~$11.84/yr | Viable low-cost fallback, weaker modern SaaS branding than `.app` or `bayancaptions.com` |
| `bayan.video` | **Unregistered (RDAP 404)** | **No** | ~$25–$30/yr | Category-clear, higher renewal cost |
| `bayanstudio.io` | **Unregistered (RDAP 404)** | **No** | ~$42–$55/yr | Developer-friendly, expensive for Bangladesh bootstrap budget |
| `bayanstudio.ai` | **Unregistered (RDAP 404)** | **No** | ~$70–$90/yr (2-yr min) | Too costly for zero-budget bootstrap stage |

*(Confirm live availability & exact checkout renewal pricing at Cloudflare Registrar or Porkbun at purchase time; RDAP 404 confirms non-registration at probe time but registries can hold premium reservations.)*

### Zero-Downtime Custom Domain Migration Plan (When Approved)
1. **Purchase & DNS:** Register chosen domain (e.g., `bayanstudio.app` or `bayancaptions.com`) on Cloudflare Registrar (zero markup, free DNSSEC, free Email Routing for `hello@<domain>`).
2. **Cloudflare Pages Custom Domain & SSL:** Bind apex domain + `www` redirect (`301` → apex) inside Cloudflare Pages (`bayan-studio` project); verify Full (Strict) TLS certificate issuance.
3. **Canonical Host & Codebase Update:** Update `SITE_ORIGIN` in `frontend/scripts/generate_seo_pages.mjs`, `validate_seo.mjs`, `frontend/index.html`, `worker` CORS allowlist (`ALLOWED_ORIGINS`), `README.md`, and `desktop/main.cjs`.
4. **Preserve Legacy `.pages.dev` Traffic:** Add a Cloudflare Pages Bulk Redirect / Worker rule issuing permanent `301` redirects from `https://bayan-studio.pages.dev/*` → `https://<new-domain>/*` (preserving paths and backlinks).
5. **Webmaster & Distribution Sync:** Verify the new **Domain Property** via automatic Cloudflare DNS TXT in Google Search Console & Bing Webmaster Tools, submit the new `sitemap.xml`, update GitHub repository website URL + Release notes, and update YouTube / LinkedIn / Facebook profile links.
