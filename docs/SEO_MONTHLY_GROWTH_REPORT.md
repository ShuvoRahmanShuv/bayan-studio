# Bayan Studio — Monthly Organic Growth & Visibility Report (Template)

**Reporting Period:** `YYYY-MM` (Copy this template monthly; fill only with real measured numbers — never estimate or fabricate data.)  
**Canonical Host:** `https://bayan-studio.pages.dev/` *(update when custom domain migrates)*

---

## 1. Indexing & Technical Health (Google Search Console + Bing Webmaster Tools)

| Metric | Prior Month | Current Month | Delta | Source |
| --- | :---: | :---: | :---: | --- |
| Public Sitemap URLs Submitted | `27` | — | — | `sitemap.xml` |
| Google Indexed URLs | `0` *(2026-12-18 baseline)* | — | — | GSC Page Indexing |
| Google `Crawled — currently not indexed` | — | — | — | GSC Page Indexing |
| Google `Discovered — currently not indexed` | — | — | — | GSC Page Indexing |
| Bing Indexed URLs | — | — | — | Bing Webmaster Tools |
| `validate_seo.mjs` Build Errors / Warnings | `0 / 0` | — | — | `npm run seo:validate` |
| Core Web Vitals (`LCP` / `INP` / `CLS` Good %) | — | — | — | GSC CWV Report |

---

## 2. Search Performance by Priority Cohort (GSC Performance Export)

| Cohort | Sample Queries Tracked | Impressions | Clicks | Avg CTR | Avg Position |
| --- | --- | :---: | :---: | :---: | :---: |
| **P1 — Brand** | `bayan studio`, `bayan studio ai`, `bayan studio subtitle translator` | — | — | — | — |
| **P2 — Arabic & Dialects** | `arabic to english video subtitles`, `arabic dialect transcription`, `bilingual rtl captions` | — | — | — | — |
| **P2 — Bangla (EN + বাংলা)** | `bangla subtitle generator`, `english to bangla subtitles`, `ভিডিওতে অটো সাবটাইটেল`, `বাংলা সাবটাইটেল` | — | — | — | — |
| **P2 — South Asian & Export** | `urdu video subtitles`, `burn subtitles into mp4`, `srt subtitle editor online` | — | — | — | — |
| **P3 — Broad Category** | `ai video caption generator`, `video subtitle translator`, `video to text converter` | — | — | — | — |

---

## 3. Privacy-Safe Organic Product Funnel (`GET /v1/admin/overview` / D1 `product_events`)

| Funnel Stage | Event Name & Channel Filter | Total Events | Unique Hashed Sessions | Conversion Rate |
| --- | --- | :---: | :---: | :---: |
| 1. Organic Landing Visit | `homepage_visit` (`channel = organic_search`) | — | — | — |
| 2. AI Search Referral Visit | `homepage_visit` (`channel = ai_search`) | — | — | — |
| 3. Studio Launch From Organic | `studio_launch` (`channel IN (organic_search, ai_search)`) | — | — | `Stage 3 / (Stage 1 + 2)` |
| 4. Project Created | `project_created` | — | — | `Stage 4 / Stage 3` |
| 5. Caption / Translation Completed | `transcription_completed` / `translation_completed` | — | — | — |
| 6. Successful Local MP4 Export | `mp4_exported` | — | — | `Stage 6 / Stage 4` |
| 7. Optional Account Created | `account_registered` | — | — | — |
| 8. Returning Visitor | `return_visit` | — | — | — |

---

## 4. Off-Page Authority & AI Answer Engine Spot Check (Priority 4)

- **New Genuine Referring Domains Earned This Month:** *(list URLs + context)*
- **YouTube Demo Views & Click-Throughs to Website:** *(YouTube Studio metrics)*
- **AI Search Citation Check (Monthly 6-Prompt Spot Check):**
  - Google AI Overview / AI Mode cited Bayan Studio: `0 / 6` *(update monthly)*
  - ChatGPT Search cited Bayan Studio: `0 / 6`
  - Perplexity cited Bayan Studio: `0 / 6`
  - Gemini cited Bayan Studio: `0 / 6`

---

## 5. Actions Completed & Next Month Priorities

1. **Implemented & Verified:** …
2. **Submitted & Awaiting Crawl:** …
3. **Indexed, Optimizing CTR/Content:** …
4. **Owner Actions Needed:** …
