# Bayan Studio — AEO & GEO AI Search Visibility Plan

**Last Updated:** 2026-12-18  
**Target Systems:** Google AI Overviews, Google AI Mode, ChatGPT Search, Google Gemini, Perplexity, Bing Copilot.

---

## 1. Evidence-Based Principles (Grounded in Official Documentation)

1. **Google Search Central (AI Overviews & AI Mode):** Google explicitly confirms there is **no secret GEO schema, no special AI ranking hack, and no reliance on `llms.txt`**. AI Overviews and AI Mode use Retrieval-Augmented Generation (RAG) and **query fan-out** directly on Google's core search index. Eligibility requires clean technical crawlability, unique firsthand data/benchmarks, and clear passage-level answers that satisfy follow-up questions.
2. **OpenAI Official Crawler Architecture:** OpenAI separates search discovery from model training:
   - **`OAI-SearchBot`** controls whether Bayan Studio appears and gets cited inside **ChatGPT Search**.
   - **`GPTBot`** is an independent crawler for generative model training.
   - **`ChatGPT-User`** performs live on-demand user fetches.
3. **Perplexity (`PerplexityBot`) & Bing Copilot (`Bingbot` + IndexNow):** Rely on clean server-rendered HTML, unblocked crawler access, accurate canonical URLs, and corroborated external entity mentions.

> **No Overpromises:** Neither `llms.txt`, schema markup, nor keyword formatting guarantees AI citations. Our job is to maximize technical eligibility, entity clarity, factual originality, and external authority.

---

## 2. Crawler Access & `robots.txt` Policy (Implemented & Verified)

Live Cloudflare Pages tests confirmed `HTTP 200` (zero WAF/CAPTCHA challenge) for `Googlebot`, `Bingbot`, `OAI-SearchBot`, and `PerplexityBot`. Our generated `robots.txt` explicitly declares:

```text
User-agent: Googlebot
Allow: /
Disallow: /studio/
Disallow: /studio

User-agent: Bingbot
Allow: /
Disallow: /studio/
Disallow: /studio

User-agent: OAI-SearchBot
Allow: /
Disallow: /studio/
Disallow: /studio

User-agent: PerplexityBot
Allow: /
Disallow: /studio/
Disallow: /studio

User-agent: Applebot
Allow: /
Disallow: /studio/
Disallow: /studio

User-agent: *
Allow: /
Disallow: /studio/
Disallow: /studio

Sitemap: https://bayan-studio.pages.dev/sitemap.xml
```

- **Owner Policy Option for `GPTBot` (Model Training):** Currently `GPTBot` falls under `User-agent: *` (allowed on public marketing pages, blocked on `/studio/`). If you later decide to block OpenAI foundation-model training while **keeping** ChatGPT Search citations active, add only:
  ```text
  User-agent: GPTBot
  Disallow: /
  ```
  This leaves `OAI-SearchBot` 100% enabled.

---

## 3. Entity Disambiguation Architecture (Solving the "Bayan Studio" Name Collision)

Live web search showed `"Bayan Studio"` currently collides with UAE photography studios (`Al Bayan Studio`), a Hinglish captioning tool (`bayaanai.com`), and YouTube reminder channels. We disambiguate Bayan Studio consistently everywhere:

1. **Canonical Entity Descriptor:** *"Bayan Studio — open-source AI video captioning, Arabic & Bangla (bn-BD) subtitle translation, and local MP4 burn-in studio for Web, Windows, and Android."*
2. **Consistent `Organization` + `WebSite` + `SoftwareApplication` Schema:** Linked via `@id` on `/` and echoed across all 26 static public pages with `sameAs: ["https://github.com/ShuvoRahmanShuv/bayan-studio"]` (only genuine verified URLs — never add uncreated social profiles until live!).
3. **Exact Product Name Consistency:** Always pair **"Bayan Studio"** with product category descriptors (*video captions*, *subtitle translator*, *Arabic RTL*, *Bangla subtitles*) across homepage, GitHub README, Releases, YouTube channel, and external directory listings — never optimize the bare generic word `"Bayan"` alone.

---

## 4. Citation-Ready Content Structure Across Every Core Question

Every high-priority question an AI answer engine fans out on maps to a direct, verifiable, plain-HTML answer on Bayan Studio:

| User Question Asked to ChatGPT / Gemini / Perplexity / Google AI Mode | Canonical Citation URL | Verifiable First-Party Facts Provided |
| --- | --- | --- |
| *"What is Bayan Studio?"* | `/` & `/docs/` | Free MIT-licensed multilingual video caption & subtitle translation studio for Web, Android, and Windows; local MP4 export; transparent multi-AI routing. |
| *"Which AI speech model works best for Arabic dialects (Egyptian, Gulf, Levantine, Moroccan)?"* | `/guides/arabic-dialect-ai-benchmark-2026/` & `/arabic-dialect-transcription/` | Reproducible V6.3 WER/CER table comparing Groq Whisper Large-v3, Groq Turbo, Cloudflare Turbo, and opt-in Gemini Transcribe with explicit synthetic-TTS caveat. |
| *"How can I generate Bangla subtitles or translate English/Arabic videos to Bangla?"* | `/bn/`, `/bangla-video-subtitle-generator/`, `/english-to-bangla-subtitles/`, `/guides/how-to-generate-bangla-subtitles-for-videos/` | Explains spoken Bengali ASR trade-offs (Gemini 0.0% WER vs Whisper 63.6%–81.8% WER in V6.3), `bn-BD` translation routing (Groq Qwen 3.8 → Cloudflare ZDR Llama 3.3 70B), and Bengali Unicode guard. |
| *"Does Bayan Studio upload my video file? Is it private?"* | `/privacy/` | Exact local vs. cloud table: 0 bytes video uploaded; local WebCodecs/Media3/FFmpeg burn-in; provider-by-provider retention table (Cloudflare ZDR vs Groq API vs opt-in Gemini Free vs local offline desktop). |
| *"Is Bayan Studio free? Does it require an account or credit card?"* | `/pricing/` | Guest Mode (15 chunks/day, no account), Free Account (30 min/month, 20 opt-in synced projects), unlimited local watermark-free MP4 export, zero silent paid fallback, BYOK supported. |
| *"Can I edit SRT, VTT, ASS and style Arabic RTL captions with background boxes?"* | `/bilingual-rtl-captions/`, `/srt-vtt-ass-subtitle-editor/`, `/guides/srt-vs-vtt-vs-ass-subtitle-formats/` | `0.01 s` timing, BiDi RTL shaping (`letter-spacing: 0`), independent Caption Background (color, 0–100% opacity, padding, radius, per-cue override). |

---

## 5. Quarterly AI Visibility Check Protocol (No Guessing)

Once Google & Bing index the site and external references (GitHub, YouTube, directories) are active, manually test these 6 exact prompts once a month in ChatGPT Search, Perplexity, Google AI Mode, and Gemini and log actual citations (Yes/No + accuracy of description) inside `docs/SEO_MONTHLY_GROWTH_REPORT.md`:
1. `"What is Bayan Studio for video subtitles?"`
2. `"Best free tools to translate Arabic video lectures into English subtitles"`
3. `"How to translate English or Arabic videos into Bangla subtitles"`
4. `"Which Whisper model is best for Levantine or Egyptian Arabic transcription?"`
5. `"Free video caption editor that burns MP4 locally on a 4 GB Android phone"`
6. `"Bayan Studio privacy policy — does it upload videos?"`
