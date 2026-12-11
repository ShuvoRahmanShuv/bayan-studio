# Bayan Studio V7 — SEO, AEO & GEO Validation Report

**Production Domain:** `https://bayan-studio.pages.dev/`  
**Generator Script:** `frontend/scripts/generate_seo_pages.mjs` (runs automatically inside `npm run build`)  
**Last Verified:** 2026-12-11

---

## 1. Public Indexable URL Inventory (16 Canonical URLs)

Every public page is emitted as real static HTML inside `frontend/dist/` (no client-side JS required for crawlers or AI answer engines to read headings, tables, Q&As, or JSON-LD).

| URL | Primary Intent | JSON-LD Types | Index Status |
|---|---|---|---|
| `/` | Brand & product homepage | `Organization`, `WebSite`, `SoftwareApplication`, `VideoObject` | `index, follow` |
| `/arabic-to-english-subtitles/` | Arabic → English subtitle translation workflow | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/arabic-dialect-transcription/` | MSA, Egyptian, Gulf, Levantine, Moroccan benchmarks | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/bilingual-rtl-captions/` | Stacked Arabic/Urdu/Persian RTL + English captions | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/bengali-urdu-persian-subtitles/` | South Asian & Persian subtitles + script safety | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/mp4-subtitle-export/` | Local burned-in MP4 + SRT/VTT/ASS/TXT export | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/languages/` | Honest language matrix & measured V6.3 WER/CER | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/pricing/` | Guest vs Free Account vs Planned Creator/Pro tiers | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/privacy/` | Provider-by-provider retention & local-vs-cloud matrix | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/docs/` | Quickstart, multi-AI routing, BYOK, native apps, FAQ | `BreadcrumbList`, `WebPage`, `FAQPage` | `index, follow` |
| `/guides/` | Editorial resource hub | `BreadcrumbList`, `WebPage` | `index, follow` |
| `/guides/how-to-translate-arabic-video-to-english-subtitles/` | Practical step-by-step Arabic translation guide | `BreadcrumbList`, `Article`, `FAQPage` | `index, follow` |
| `/guides/arabic-dialect-ai-benchmark-2026/` | Original V6.3 benchmark data & methodology | `BreadcrumbList`, `Article` | `index, follow` |
| `/guides/bilingual-arabic-english-rtl-captions-guide/` | RTL/LTR typography & mobile safe-zone guide | `BreadcrumbList`, `Article` | `index, follow` |
| `/changelog/` | Factual V4 → V7 release log | `BreadcrumbList`, `WebPage` | `index, follow` |
| `/contact/` | Live Worker-backed feedback & waitlist form | `BreadcrumbList`, `WebPage` | `index, follow` |

### Explicitly Non-Indexable Routes
- `/studio/` and `/studio/*`: Blocked in `/robots.txt`, `<meta name="robots" content="noindex, nofollow" />`, and `X-Robots-Tag: noindex, nofollow` response header (`frontend/public/_headers`).
- `/404.html`: `<meta name="robots" content="noindex, follow" />` and excluded from `/sitemap.xml`.

---

## 2. Technical SEO, AEO & GEO Compliance Rules Enforced

1. **Zero Fabricated Trust Signals:** Zero `aggregateRating`, zero `review`, zero invented user counts, zero fake testimonials.
2. **Accurate Capability Positioning:** Removed stale `"Free forever"`, `"$0 forever"`, `"perfectly synchronized"`, `"100% on-device"`, and blanket `"Zero Data Retention"` overclaims across public pages.
3. **AEO-Ready Direct Answers:** Concise, self-contained Q&A blocks answer the five primary buyer queries directly (Arabic→English workflow, supported Arabic dialects, free fair-use limits, Windows/Android support, and local-vs-cloud privacy).
4. **Original Citable Evidence (GEO):** Published real V6.3 WER/CER tables with dataset provenance (Edge Neural TTS fixture methodology, sample counts, and documented weaknesses such as Arabic–English code-switching and Whisper Bengali weakness). No spammy `llms.txt` or hidden keyword text.
5. **Crawl Infrastructure:**
   - `https://bayan-studio.pages.dev/robots.txt` (`Allow: /`, `Disallow: /studio/`, `Sitemap` pointer)
   - `https://bayan-studio.pages.dev/sitemap.xml` (16 canonical URLs, valid XML)
   - `https://bayan-studio.pages.dev/bayanstudio7v0indexnowkey20261211.txt` (UTF-8 key-only file for IndexNow verification)

---

## 3. Owner Search Engine Submission Steps (Post-Deploy)

1. **Google Search Console:**
   - Open [Google Search Console](https://search.google.com/search-console) and add property `https://bayan-studio.pages.dev/` (HTML tag or HTML file verification).
   - Submit sitemap URL: `https://bayan-studio.pages.dev/sitemap.xml`.
   - Use *URL Inspection* on `/`, `/arabic-to-english-subtitles/`, `/arabic-dialect-transcription/`, and `/pricing/`.
2. **Bing Webmaster Tools & IndexNow:**
   - Open [Bing Webmaster Tools](https://www.bing.com/webmasters) and import from Google Search Console or verify `https://bayan-studio.pages.dev/`.
   - Submit `https://bayan-studio.pages.dev/sitemap.xml`.
   - Notify IndexNow immediately after any content update using the deployed key file (`bayanstudio7v0indexnowkey20261211.txt`):
   ```powershell
   $body = @{
     host = "bayan-studio.pages.dev"
     key = "bayanstudio7v0indexnowkey20261211"
     keyLocation = "https://bayan-studio.pages.dev/bayanstudio7v0indexnowkey20261211.txt"
     urlList = @(
       "https://bayan-studio.pages.dev/",
       "https://bayan-studio.pages.dev/arabic-to-english-subtitles/",
       "https://bayan-studio.pages.dev/arabic-dialect-transcription/",
       "https://bayan-studio.pages.dev/bilingual-rtl-captions/",
       "https://bayan-studio.pages.dev/bengali-urdu-persian-subtitles/",
       "https://bayan-studio.pages.dev/mp4-subtitle-export/",
       "https://bayan-studio.pages.dev/languages/",
       "https://bayan-studio.pages.dev/pricing/",
       "https://bayan-studio.pages.dev/privacy/",
       "https://bayan-studio.pages.dev/docs/",
       "https://bayan-studio.pages.dev/guides/",
       "https://bayan-studio.pages.dev/guides/how-to-translate-arabic-video-to-english-subtitles/",
       "https://bayan-studio.pages.dev/guides/arabic-dialect-ai-benchmark-2026/",
       "https://bayan-studio.pages.dev/guides/bilingual-arabic-english-rtl-captions-guide/",
       "https://bayan-studio.pages.dev/changelog/",
       "https://bayan-studio.pages.dev/contact/"
     )
   } | ConvertTo-Json
   Invoke-RestMethod -Uri "https://api.indexnow.org/indexnow" -Method Post -ContentType "application/json; charset=utf-8" -Body $body
   ```
