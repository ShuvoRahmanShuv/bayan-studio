#!/usr/bin/env node
/**
 * Bayan Studio V7 — Static Public SEO / AEO / GEO Page Generator
 * Generates crawlable, server-free static HTML landing pages, guides, pricing,
 * privacy, docs, changelog, contact form, 404.html, robots.txt, sitemap.xml,
 * and IndexNow key verification inside frontend/dist/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "..", "dist");
const SITE_ORIGIN = "https://bayan-studio.pages.dev";
const API_ORIGIN = "https://bayan-studio-api.bayan-studio.workers.dev";
const GITHUB_URL = "https://github.com/ShuvoRahmanShuv/bayan-studio";
const RELEASE_V62_URL = `${GITHUB_URL}/releases/tag/v6.2.0`;
const LASTMOD = "2026-12-11";
const INDEXNOW_KEY = "bayanstudio7v0indexnowkey20261211";

const SEO_CSS = `:root {
  --bg: #07090d;
  --surface: #0f141d;
  --surface-2: #151c28;
  --border: rgba(255, 255, 255, 0.09);
  --border-gold: rgba(212, 165, 74, 0.34);
  --text: #f3f5f8;
  --muted: #a6b0c3;
  --gold: #d4a54a;
  --gold-bright: #f0c975;
  --emerald: #34d399;
  --amber: #f59e0b;
  --radius: 14px;
  --max-w: 1120px;
}
* { box-sizing: border-box; }
html { color-scheme: dark; scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--gold-bright); text-decoration: none; }
a:hover { text-decoration: underline; }
.skip-link {
  position: absolute; left: -9999px; top: 8px;
  background: var(--gold); color: #090b0f; padding: 8px 14px; border-radius: 8px; font-weight: 700;
}
.skip-link:focus { left: 16px; z-index: 100; }
.wrap { max-width: var(--max-w); margin: 0 auto; padding: 0 20px; }
.site-header {
  position: sticky; top: 0; z-index: 40;
  background: rgba(7, 9, 13, 0.92);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}
.header-inner {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  min-height: 68px; flex-wrap: wrap; padding: 10px 0;
}
.brand {
  display: inline-flex; align-items: center; gap: 10px;
  color: var(--text); font-weight: 700; font-size: 1.05rem; letter-spacing: -0.02em;
}
.brand:hover { text-decoration: none; }
.brand-sub { display: block; font-size: 0.7rem; font-weight: 500; color: var(--muted); letter-spacing: 0.04em; text-transform: uppercase; }
.nav-links { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; font-size: 0.9rem; }
.nav-links a { color: var(--muted); font-weight: 500; }
.nav-links a:hover, .nav-links a[aria-current="page"] { color: var(--text); text-decoration: none; }
.nav-links a.btn-primary, .nav-links a.btn-primary:hover { color: #090b10; font-weight: 700; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.92rem;
  border: 1px solid transparent; cursor: pointer; transition: transform 0.12s ease, opacity 0.15s ease;
}
.btn:hover { text-decoration: none; opacity: 0.94; }
.btn-primary {
  background: linear-gradient(135deg, #d4a54a, #b6842c);
  color: #090b10;
}
.btn-secondary {
  background: var(--surface-2); color: var(--text); border-color: var(--border);
}
.breadcrumbs {
  font-size: 0.84rem; color: var(--muted); padding: 20px 0 8px;
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
}
.breadcrumbs a { color: var(--muted); }
.breadcrumbs a:hover { color: var(--gold-bright); }
.hero {
  padding: 34px 0 40px;
  border-bottom: 1px solid var(--border);
}
.eyebrow {
  display: inline-block; font-size: 0.76rem; font-weight: 700; letter-spacing: 0.08em;
  text-transform: uppercase; color: var(--gold-bright);
  background: rgba(212, 165, 74, 0.12); border: 1px solid var(--border-gold);
  padding: 5px 11px; border-radius: 999px; margin-bottom: 14px;
}
h1, h2, h3 { font-family: "Space Grotesk", "Inter", system-ui, sans-serif; line-height: 1.2; letter-spacing: -0.02em; }
h1 { font-size: clamp(1.9rem, 4vw, 3rem); margin: 0 0 14px; max-width: 24ch; }
.lead { font-size: 1.08rem; color: var(--muted); max-width: 68ch; margin: 0 0 22px; }
.cta-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.section { padding: 42px 0; border-bottom: 1px solid var(--border); }
.section:last-of-type { border-bottom: none; }
.section h2 { font-size: clamp(1.35rem, 2.4vw, 1.9rem); margin: 0 0 12px; }
.section p { color: var(--muted); max-width: 74ch; }
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; margin-top: 20px; }
.grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; margin-top: 20px; }
.card {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 20px;
}
.card.highlight { border-color: var(--border-gold); background: linear-gradient(180deg, rgba(212,165,74,0.08), var(--surface)); }
.card h3 { margin: 0 0 8px; font-size: 1.08rem; color: var(--text); }
.card p, .card li { color: var(--muted); font-size: 0.94rem; }
.card ul { padding-left: 18px; margin: 10px 0 0; }
.badge {
  display: inline-block; font-size: 0.72rem; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.05em; padding: 3px 8px; border-radius: 6px; margin-bottom: 10px;
}
.badge-live { background: rgba(52, 211, 153, 0.14); color: var(--emerald); border: 1px solid rgba(52, 211, 153, 0.35); }
.badge-planned { background: rgba(245, 158, 11, 0.14); color: var(--amber); border: 1px solid rgba(245, 158, 11, 0.35); }
.badge-optin { background: rgba(212, 165, 74, 0.14); color: var(--gold-bright); border: 1px solid var(--border-gold); }
.table-wrap { overflow-x: auto; margin-top: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid var(--border); vertical-align: top; }
th { color: var(--text); font-weight: 600; background: rgba(255,255,255,0.03); }
td { color: var(--muted); }
tr:last-child td { border-bottom: none; }
.rtl { direction: rtl; font-family: "Noto Naskh Arabic", "Segoe UI", serif; font-size: 1.15rem; color: var(--text); }
.callout {
  background: var(--surface-2); border-left: 3px solid var(--gold);
  border-radius: 0 var(--radius) var(--radius) 0; padding: 16px 18px; margin: 20px 0;
  color: var(--muted); font-size: 0.94rem;
}
.callout strong { color: var(--text); }
.faq-list { display: grid; gap: 12px; margin-top: 18px; }
.faq-item {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 16px 18px;
}
.faq-item h3 { margin: 0 0 6px; font-size: 1rem; color: var(--text); }
.faq-item p { margin: 0; font-size: 0.94rem; color: var(--muted); }
.price { font-size: 2rem; font-weight: 800; color: var(--text); margin: 8px 0; font-family: "Space Grotesk", sans-serif; }
.price span { font-size: 0.9rem; font-weight: 500; color: var(--muted); }
.form-stack { display: grid; gap: 14px; max-width: 620px; margin-top: 18px; }
.form-stack label { display: grid; gap: 6px; font-size: 0.9rem; color: var(--text); font-weight: 500; }
.form-stack input, .form-stack select, .form-stack textarea {
  width: 100%; background: var(--surface); color: var(--text);
  border: 1px solid var(--border); border-radius: 10px; padding: 11px 13px;
  font: inherit;
}
.form-stack input:focus, .form-stack select:focus, .form-stack textarea:focus {
  outline: 2px solid var(--gold); border-color: transparent;
}
.form-status { min-height: 22px; font-size: 0.9rem; color: var(--emerald); }
.form-status.error { color: #f87171; }
.article-body h2 { margin-top: 32px; }
.article-body h3 { margin-top: 22px; color: var(--text); }
.article-body ul, .article-body ol { color: var(--muted); padding-left: 20px; max-width: 72ch; }
.article-body li { margin-bottom: 6px; }
.site-footer {
  border-top: 1px solid var(--border);
  background: #05070a;
  padding: 40px 0 32px;
  margin-top: 40px;
}
.footer-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 24px; }
.footer-col h4 { margin: 0 0 10px; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text); }
.footer-col ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 7px; font-size: 0.88rem; }
.footer-col a { color: var(--muted); }
.footer-col a:hover { color: var(--gold-bright); }
.footer-bottom {
  margin-top: 28px; padding-top: 18px; border-top: 1px solid var(--border);
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px;
  font-size: 0.82rem; color: var(--muted);
}
@media (max-width: 640px) {
  .header-inner { gap: 10px; }
  .nav-links { gap: 12px; font-size: 0.85rem; }
  .hero { padding: 24px 0 28px; }
  .section { padding: 30px 0; }
}
`;

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildJsonLd(page) {
  const canonical = `${SITE_ORIGIN}${page.urlPath}`;
  const items = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
        ...(page.parentCrumb
          ? [{ "@type": "ListItem", position: 2, name: page.parentCrumb.name, item: `${SITE_ORIGIN}${page.parentCrumb.path}` }]
          : []),
        {
          "@type": "ListItem",
          position: page.parentCrumb ? 3 : 2,
          name: page.crumbTitle,
          item: canonical,
        },
      ],
    },
  ];

  if (page.schemaType === "Article") {
    items.push({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: page.h1,
      description: page.description,
      url: canonical,
      datePublished: LASTMOD,
      dateModified: LASTMOD,
      author: { "@type": "Organization", name: "Bayan Studio", url: `${SITE_ORIGIN}/` },
      publisher: {
        "@type": "Organization",
        name: "Bayan Studio",
        url: `${SITE_ORIGIN}/`,
        logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/icons/icon-512.png` },
      },
      image: `${SITE_ORIGIN}/brand/og-image.png`,
    });
  } else {
    items.push({
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: page.title,
      description: page.description,
      url: canonical,
      isPartOf: { "@type": "WebSite", name: "Bayan Studio", url: `${SITE_ORIGIN}/` },
    });
  }

  if (page.faqs && page.faqs.length > 0) {
    items.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: page.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }

  return items
    .map((obj) => `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2)}\n</script>`)
    .join("\n  ");
}

function renderFaqs(faqs) {
  if (!faqs || faqs.length === 0) return "";
  return `
  <section class="section" id="faq">
    <div class="wrap">
      <h2>Frequently Asked Questions</h2>
      <div class="faq-list">
        ${faqs
          .map(
            (f) => `<div class="faq-item">
          <h3>${esc(f.q)}</h3>
          <p>${esc(f.a)}</p>
        </div>`
          )
          .join("\n        ")}
      </div>
    </div>
  </section>`;
}

function renderPage(page) {
  const canonical = `${SITE_ORIGIN}${page.urlPath}`;
  const navCurrent = (href) => (page.urlPath === href ? ' aria-current="page"' : "");
  const robotsMeta = page.noindex ? "noindex, follow" : "index, follow";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}" />
  <meta name="robots" content="${robotsMeta}" />
  <meta name="theme-color" content="#07090d" />
  ${page.noindex ? "" : `<link rel="canonical" href="${esc(canonical)}" />`}
  <meta property="og:type" content="${page.schemaType === "Article" ? "article" : "website"}" />
  <meta property="og:site_name" content="Bayan Studio" />
  <meta property="og:title" content="${esc(page.title)}" />
  <meta property="og:description" content="${esc(page.description)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="${SITE_ORIGIN}/brand/og-image.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(page.title)}" />
  <meta name="twitter:description" content="${esc(page.description)}" />
  <meta name="twitter:image" content="${SITE_ORIGIN}/brand/og-image.png" />
  <link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
  <link rel="apple-touch-icon" href="/icons/icon-192.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Naskh+Arabic:wght@500;700&family=Space+Grotesk:wght@600;700&display=swap" />
  <link rel="stylesheet" href="/seo.css" />
  ${page.noindex ? "" : buildJsonLd(page)}
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img src="/brand/bayan-icon-dark.svg" alt="Bayan Studio logo" width="32" height="32" />
        <span>Bayan Studio<span class="brand-sub">AI Video Captions</span></span>
      </a>
      <nav class="nav-links" aria-label="Primary navigation">
        <a href="/arabic-to-english-subtitles/"${navCurrent("/arabic-to-english-subtitles/")}>Arabic→English</a>
        <a href="/languages/"${navCurrent("/languages/")}>Languages</a>
        <a href="/pricing/"${navCurrent("/pricing/")}>Pricing</a>
        <a href="/privacy/"${navCurrent("/privacy/")}>Privacy</a>
        <a href="/guides/"${navCurrent("/guides/")}>Guides</a>
        <a href="/docs/"${navCurrent("/docs/")}>Docs</a>
        <a class="btn btn-primary" href="/studio/">Open Studio</a>
      </nav>
    </div>
  </header>

  <main id="main-content">
    <div class="wrap">
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">Home</a>
        ${
          page.parentCrumb
            ? `<span aria-hidden="true">/</span><a href="${page.parentCrumb.path}">${esc(page.parentCrumb.name)}</a>`
            : ""
        }
        <span aria-hidden="true">/</span>
        <span aria-current="page">${esc(page.crumbTitle)}</span>
      </nav>
    </div>

    <section class="hero">
      <div class="wrap">
        <span class="eyebrow">${esc(page.eyebrow)}</span>
        <h1>${esc(page.h1)}</h1>
        <p class="lead">${esc(page.lead)}</p>
        <div class="cta-row">
          <a class="btn btn-primary" href="/studio/">Launch Bayan Studio — Free</a>
          ${page.secondaryCta ? `<a class="btn btn-secondary" href="${page.secondaryCta.href}">${esc(page.secondaryCta.label)}</a>` : ""}
        </div>
      </div>
    </section>

    ${page.bodyHtml}
    ${renderFaqs(page.faqs)}

    <section class="section">
      <div class="wrap">
        <div class="card highlight">
          <h2>Try Bayan Studio on Your Own Video</h2>
          <p>Start immediately in Guest Mode (15 free Cloud AI chunks/day, no account required) or create an optional free account for 30 Cloud AI minutes/month, saved settings, and opt-in subtitle sync. Your original video file never leaves your device.</p>
          <div class="cta-row" style="margin-top:16px;">
            <a class="btn btn-primary" href="/studio/">Open Web Studio</a>
            <a class="btn btn-secondary" href="/pricing/">Compare Free &amp; Planned Tiers</a>
            <a class="btn btn-secondary" href="${RELEASE_V62_URL}" target="_blank" rel="noopener noreferrer">Windows &amp; Android Downloads</a>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-col">
          <h4>Product</h4>
          <ul>
            <li><a href="/">Homepage</a></li>
            <li><a href="/studio/">Launch Web Studio</a></li>
            <li><a href="/arabic-to-english-subtitles/">Arabic→English Subtitles</a></li>
            <li><a href="/arabic-dialect-transcription/">Arabic Dialect Transcription</a></li>
            <li><a href="/bilingual-rtl-captions/">Bilingual RTL Captions</a></li>
            <li><a href="/bengali-urdu-persian-subtitles/">Bengali, Urdu &amp; Persian</a></li>
            <li><a href="/mp4-subtitle-export/">MP4, SRT, VTT &amp; ASS Export</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Resources &amp; Trust</h4>
          <ul>
            <li><a href="/languages/">Language &amp; Benchmark Matrix</a></li>
            <li><a href="/pricing/">Pricing &amp; Quotas</a></li>
            <li><a href="/privacy/">Privacy &amp; Data Handling</a></li>
            <li><a href="/docs/">Documentation &amp; FAQ</a></li>
            <li><a href="/guides/">Guides &amp; Benchmarks</a></li>
            <li><a href="/changelog/">Changelog</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Apps &amp; Community</h4>
          <ul>
            <li><a href="${RELEASE_V62_URL}" target="_blank" rel="noopener noreferrer">Windows &amp; Android v6.2.0</a></li>
            <li><a href="${GITHUB_URL}" target="_blank" rel="noopener noreferrer">GitHub Repository</a></li>
            <li><a href="/contact/">Contact &amp; Feedback</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>Bayan Studio — Multi-AI Video Captioning &amp; Translation Studio (V7).</span>
        <span>Video decoding and MP4 rendering stay local; Cloud AI processes compact audio chunks under disclosed provider terms.</span>
      </div>
    </div>
  </footer>
  ${page.extraScript || ""}
</body>
</html>`;
}

const PAGES = [
  {
    slug: "arabic-to-english-subtitles",
    urlPath: "/arabic-to-english-subtitles/",
    crumbTitle: "Arabic to English Subtitles",
    eyebrow: "CORE WORKFLOW · ARABIC → ENGLISH",
    title: "Arabic to English Video Subtitles with Multi-AI & Glossary | Bayan Studio",
    description:
      "Transcribe Arabic videos and translate them into natural English subtitles with separate ASR and translation models, Hijri/scholarly glossary rules, and local MP4 export.",
    h1: "Arabic to English Video Subtitles That Keep Meaning and Context",
    lead:
      "Bayan Studio separates speech recognition from contextual translation so you can inspect the original Arabic transcript, lock proper names and Hijri dates in your glossary, edit timestamps cleanly, and export burned-in MP4 or SRT/VTT/ASS files.",
    secondaryCta: { href: "/guides/how-to-translate-arabic-video-to-english-subtitles/", label: "Read Step-by-Step Guide" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Why Two-Stage AI Beats Single-Pass Subtitle Generators</h2>
        <p>Many subtitle tools fold Arabic speech recognition and English translation into a single opaque pass. When a proper noun, scholarly term, or dialect idiom gets misheard, you cannot tell whether the speech recognizer or the translator failed. Bayan Studio keeps both layers visible and independently editable.</p>
        <div class="grid-3">
          <div class="card">
            <h3>1. Separate Arabic ASR</h3>
            <p>Auto mode routes compact audio chunks (&le;60 s) to Groq Whisper Large-v3 or Turbo with automatic Cloudflare Workers AI fallback, preserving Arabic script and word-level timing metadata.</p>
          </div>
          <div class="card">
            <h3>2. Contextual English Translation</h3>
            <p>An independent LLM translation pass (Groq Qwen 3.8, Cloudflare Llama 4 Scout, or opt-in Gemini Flash-Lite / OpenRouter Free) translates the verified Arabic text instead of guessing from raw audio.</p>
          </div>
          <div class="card">
            <h3>3. Glossary &amp; Manual Edit Protection</h3>
            <p>Lock terms such as <span class="rtl">ابن تيمية</span> &rarr; <strong>Ibn Taymiyyah</strong> or <span class="rtl">661 للهجرة</span> &rarr; <strong>661 AH</strong>. Re-translate individual cues with AI without wiping out your manual timing or wording fixes.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Measured V6.3 Arabic Translation Consistency</h2>
        <p>Evaluated independently of ASR on 5 reference Arabic cues covering MSA scholarly biographies, Hijri dates, and Egyptian/Moroccan expressions with a 6-term glossary:</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Translation Provider &amp; Model</th><th>Glossary &amp; Proper-Name Recall</th><th>Dialect Nuance Observed</th><th>Avg Latency</th></tr>
            </thead>
            <tbody>
              <tr><td>Groq (<code>qwen/qwen3.8-27b</code>)</td><td>14 / 14 (100% on 5-cue suite)</td><td>Strong MSA &amp; Egyptian; translated Moroccan <em>نوجدو</em> loosely as &ldquo;find&rdquo;</td><td>2,251 ms</td></tr>
              <tr><td>Cloudflare AI (<code>llama-4-scout-17b-16e-instruct</code>)</td><td>14 / 14 (100% on 5-cue suite)</td><td>Accurately rendered Moroccan <em>نوجدو</em> (&ldquo;produce&rdquo;) and Egyptian <em>متشيلش هم</em> (&ldquo;Don't worry&rdquo;)</td><td>6,884 ms</td></tr>
            </tbody>
          </table>
        </div>
        <div class="callout">
          <strong>Honest scope note:</strong> All benchmarks are measured on a documented controlled test suite of 10 synthetic Edge Neural TTS audio fixtures and 5 reference Arabic cues. Real-world noisy rooms, overlapping speakers, or heavy Arabic-English code-switching require human review in the Studio editor before final export.
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio upload my full Arabic video file to generate English subtitles?",
        a: "No. Bayan Studio extracts compact 16 kHz mono audio chunks locally on your device. In Cloud AI mode, only those short audio chunks are sent to your chosen AI provider for transcription and translation, while the original video file and MP4 rendering stay on your device.",
      },
      {
        q: "Can I edit the Arabic transcript and re-translate just one subtitle cue?",
        a: "Yes. You can edit the Arabic source text inline, click Re-translate (AI) on that individual segment, and preserve word-level timing metadata and your manual edits on all other segments.",
      },
      {
        q: "How does Bayan Studio handle Islamic terminology, names, and Hijri dates?",
        a: "Bayan Studio includes a customizable Glossary panel where you map Arabic terms, scholarly names, and Hijri date expressions to exact English spellings applied during contextual translation.",
      },
    ],
  },
  {
    slug: "arabic-dialect-transcription",
    urlPath: "/arabic-dialect-transcription/",
    crumbTitle: "Arabic Dialect Transcription",
    eyebrow: "DIALECT AWARENESS · MSA, EGYPTIAN, GULF, LEVANTINE, MOROCCAN",
    title: "Arabic Dialect Video Transcription (MSA, Egyptian, Gulf, Levantine, Moroccan) | Bayan Studio",
    description:
      "Compare real measured WER and CER across Modern Standard Arabic, Egyptian, Gulf, Levantine, and Moroccan Darija using Bayan Studio's multi-AI provider selector.",
    h1: "Arabic Dialect Transcription Backed by Measured Provider Benchmarks",
    lead:
      "No single speech model wins every Arabic dialect. Bayan Studio lets you pick the best engine per dialect — Groq Whisper Large-v3, Groq Turbo, Cloudflare Whisper Turbo, or opt-in Gemini Transcribe — using real measured error rates.",
    secondaryCta: { href: "/guides/arabic-dialect-ai-benchmark-2026/", label: "Full V6.3 Benchmark Report" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Measured V6.3 Arabic Dialect WER / CER Comparison</h2>
        <p>Tested on Bayan Studio's documented V6.3 Edge Neural TTS fixture suite (1 clean clip per dialect/domain, <code>target_language=none</code>, normalized Arabic script without diacritics):</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Arabic Variant</th><th>Groq Whisper Turbo</th><th>Groq Whisper Large-v3</th><th>Cloudflare Turbo</th><th>Gemini Transcribe (Opt-In)</th></tr>
            </thead>
            <tbody>
              <tr><td>MSA (Technical)</td><td><strong>0.0% WER</strong> (0.0% CER)</td><td><strong>0.0% WER</strong> (0.0% CER)</td><td><strong>0.0% WER</strong> (0.0% CER)</td><td>14.3% WER (6.8% CER)</td></tr>
              <tr><td>MSA (Historical + Hijri 661)</td><td>16.7% WER (6.1% CER)</td><td><strong>8.3% WER</strong> (2.0% CER)</td><td>16.7% WER (6.1% CER)</td><td>16.7% WER (3.4% CER)</td></tr>
              <tr><td>Egyptian (<code>ar-eg</code>)</td><td>41.2% WER (12.1% CER)</td><td>35.3% WER (10.1% CER)</td><td>23.5% WER (9.1% CER)</td><td><strong>11.8% WER</strong> (4.0% CER)</td></tr>
              <tr><td>Gulf (<code>ar-sa</code>)</td><td><strong>6.2% WER</strong> (1.5% CER)</td><td>12.5% WER (3.8% CER)</td><td><strong>6.2% WER</strong> (1.5% CER)</td><td>18.8% WER (5.3% CER)</td></tr>
              <tr><td>Levantine (<code>ar-lb</code>)</td><td>62.5% WER (22.7% CER)</td><td><strong>31.2% WER</strong> (12.5% CER)</td><td>50.0% WER (15.9% CER)</td><td>37.5% WER (11.4% CER)</td></tr>
              <tr><td>Moroccan Darija (<code>ar-ma</code>)</td><td>25.0% WER (4.4% CER)</td><td>25.0% WER (4.4% CER)</td><td>25.0% WER (4.4% CER)</td><td><strong>12.5% WER</strong> (2.2% CER)</td></tr>
              <tr><td>Arabic–English Code-Switch</td><td>58.8% WER</td><td>52.9% WER</td><td>58.8% WER</td><td>52.9% WER</td></tr>
            </tbody>
          </table>
        </div>
        <div class="callout">
          <strong>Known weakness — Arabic–English code-switching:</strong> When an explicit Arabic language hint is set, all four tested models transliterate embedded English words (like &ldquo;Cloudflare&rdquo; or &ldquo;API&rdquo;) into Arabic letters. Leave source language on <em>Auto-detect</em> or correct technical English nouns in the inline editor.
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Practical Routing Recommendations Inside Bayan Studio</h2>
        <div class="grid-2">
          <div class="card">
            <h3>MSA, Gulf &amp; Levantine Lectures</h3>
            <p>Use <strong>Auto</strong> (Groq Whisper) or explicitly pick <strong>Groq Whisper Large-v3</strong> for Levantine and historical Arabic with numerals and scholarly names. Word-level timestamps are included for karaoke highlight sync.</p>
          </div>
          <div class="card">
            <h3>Egyptian &amp; Moroccan Darija</h3>
            <p>Start with <strong>Cloudflare Whisper Turbo</strong> or <strong>Groq Large-v3</strong> for privacy-first word timestamps, or opt in to <strong>Google Gemini Transcribe</strong> when you need lower dialect WER and accept Google's free-tier data policy.</p>
          </div>
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Which AI model performed best on Levantine Arabic in Bayan Studio's tests?",
        a: "Groq Whisper Large-v3 cut Levantine WER in half compared to Whisper Large-v3 Turbo (31.2% vs 62.5% on our Levantine test fixture), while retaining word-level timestamps.",
      },
      {
        q: "Does Moroccan Darija work reliably?",
        a: "Moroccan Darija reached 12.5% WER with opt-in Gemini Transcribe and 25.0% WER across Whisper Large-v3 and Turbo on our clean synthetic test fixture. For fast colloquial Darija with background noise, expect manual review in the Studio editor.",
      },
    ],
  },
  {
    slug: "bilingual-rtl-captions",
    urlPath: "/bilingual-rtl-captions/",
    crumbTitle: "Bilingual RTL Captions",
    eyebrow: "TYPOGRAPHY & DIRECTIONALITY · ARABIC + ENGLISH",
    title: "Bilingual Arabic + English RTL Video Captions | Bayan Studio",
    description:
      "Stack right-to-left Arabic, Urdu, or Persian captions cleanly alongside left-to-right English translations with proper BiDi shaping, safe margins, and live preview.",
    h1: "Bilingual RTL + LTR Video Captions Without Broken Arabic Shaping",
    lead:
      "Standard video editors frequently reverse Arabic punctuation, split connected glyphs, or collide stacked lines. Bayan Studio renders right-to-left Arabic, Urdu, and Persian lines properly alongside English translations across preview, ASS/SRT export, and burned-in MP4.",
    secondaryCta: { href: "/guides/bilingual-arabic-english-rtl-captions-guide/", label: "Read Bilingual Caption Guide" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Built Specifically for Bidirectional Scripts</h2>
        <div class="grid-3">
          <div class="card">
            <h3>True RTL + LTR Stacking</h3>
            <p>Display Arabic, Urdu, or Persian on top and English below (or English-only / original-only) with independent font scaling, line spacing, and directional isolation so punctuation stays on the right side.</p>
          </div>
          <div class="card">
            <h3>Karaoke Word Highlighting</h3>
            <p>When word-level timestamps are present (Groq and Cloudflare Whisper routes), highlight active spoken words cleanly while keeping multi-digit numbers like <code>661 AH</code> grouped together.</p>
          </div>
          <div class="card">
            <h3>Safe-Area Styling Presets</h3>
            <p>Choose Documentary, YouTube, Karaoke, or Bilingual RTL presets with backdrop opacity, outline width, vertical margin, and real-time canvas preview before rendering MP4.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Example Bilingual Caption Output</h2>
        <div class="card" style="text-align:center;padding:28px;">
          <div class="rtl" style="margin-bottom:8px;">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة</div>
          <div style="color:#f0c975;font-weight:600;font-size:1.05rem;">Imam Ibn Taymiyyah was born in the city of Harran in 661 AH.</div>
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Can I show both the original Arabic and the English translation in the final MP4?",
        a: "Yes. Switch the display mode to Bilingual in the Studio style controls to burn both the right-to-left Arabic line and the left-to-right English line directly into your exported MP4 video.",
      },
      {
        q: "Does editing a bilingual caption ruin its word timestamps?",
        a: "No. Bayan Studio V6.3 preserves existing word-level timestamps when you edit translation text and rescales them proportionally when you adjust cue start or end boundaries.",
      },
    ],
  },
  {
    slug: "bengali-urdu-persian-subtitles",
    urlPath: "/bengali-urdu-persian-subtitles/",
    crumbTitle: "Bengali, Urdu & Persian Subtitles",
    eyebrow: "SOUTH ASIAN & PERSIAN LANGUAGES",
    title: "Bengali, Urdu & Persian to English Video Subtitles | Bayan Studio",
    description:
      "Generate Bengali, Urdu, and Persian subtitles with English translation, native-script validation preventing Devanagari script drift, and honest V6.3 provider benchmarks.",
    h1: "Bengali, Urdu & Persian Video Subtitles With Script-Safe Validation",
    lead:
      "Whisper models frequently confuse Urdu with Hindi Devanagari or degrade on Bengali speech. Bayan Studio combines explicit language selection, native-script validation, and multi-provider routing so you can pick the right engine for each language.",
    secondaryCta: { href: "/languages/", label: "View Full Language Matrix" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Measured V6.3 Results for Bengali, Urdu &amp; Persian</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Language</th><th>Best Tested Engine</th><th>Measured WER / CER</th><th>Script Integrity &amp; Notes</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>Persian (Farsi)</strong></td><td>Groq Whisper Turbo &amp; Cloudflare Turbo</td><td><strong>0.0% WER</strong> (0.0% CER)</td><td>100% Persian/Arabic script; Groq Large-v3 scored 8.3% WER on the same clip.</td></tr>
              <tr><td><strong>Urdu</strong></td><td>Groq Turbo, Groq Large-v3 &amp; Cloudflare Turbo</td><td><strong>7.1% WER</strong> (2.0% CER)</td><td>100% Nastaliq/Arabic script with 0 Devanagari letters when language is set to Urdu (<code>ur</code>).</td></tr>
              <tr><td><strong>Bengali (Bangla)</strong></td><td>Google Gemini Transcribe (Opt-In)</td><td><strong>0.0% WER</strong> (0.0% CER)</td><td>Whisper models scored 63.6%–81.8% WER on Bengali speech; opt-in Gemini Transcribe is strongly recommended for Bangla videos.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="callout">
          <strong>Important Bangla guidance:</strong> If you are captioning Bengali videos, open <em>AI Engine Settings</em> in Bayan Studio and explicitly opt in to <strong>Google Gemini Transcribe</strong> (after reviewing Google's Free Tier data notice) rather than relying on default Whisper routes, which still exhibit high Bengali error rates.
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Why does Whisper sometimes output Devanagari Hindi letters for Urdu videos?",
        a: "Automatic language detection often confuses spoken Urdu and Hindi because their spoken phonology overlaps. Selecting Urdu manually in Bayan Studio locks the language hint and produced 0 Devanagari characters across all three Whisper routes in our V6.3 test.",
      },
      {
        q: "Which provider works best for Bengali (Bangla) videos in Bayan Studio?",
        a: "In our V6.3 benchmark, opt-in Google Gemini Transcribe achieved 0.0% WER on the clean Bengali test fixture, while Whisper Large-v3 and Turbo scored 63.6% to 81.8% WER. Note that Gemini Free requires explicit opt-in consent and does not return native word-level karaoke timestamps.",
      },
    ],
  },
  {
    slug: "mp4-subtitle-export",
    urlPath: "/mp4-subtitle-export/",
    crumbTitle: "MP4, SRT, VTT & ASS Export",
    eyebrow: "LOCAL VIDEO RENDERING & SUBTITLE FILES",
    title: "Export Burned-In MP4 Videos & SRT, VTT, ASS Subtitles Locally | Bayan Studio",
    description:
      "Burn styled bilingual subtitles directly into MP4 videos on your own device using WebCodecs, native Android Media3, or FFmpeg, plus export SRT, VTT, ASS, and TXT.",
    h1: "Export Burned-In MP4 Videos — Plus SRT, VTT, ASS & TXT",
    lead:
      "Bayan Studio is a complete video captioning editor, not just a transcript generator. Preview your styled captions over real video frames, fix timing down to 0.01 seconds, and export finished subtitled MP4 files locally without uploading raw video.",
    secondaryCta: { href: "/studio/", label: "Try Export in Studio" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Platform-Native Local Export Pipelines</h2>
        <div class="grid-3">
          <div class="card">
            <h3>Web &amp; PWA (WebCodecs + Canvas)</h3>
            <p>Composites styled subtitles directly onto video frames and encodes H.264 MP4 locally inside your browser using hardware-accelerated WebCodecs and <code>mp4-muxer</code>.</p>
          </div>
          <div class="card">
            <h3>Android App (Native Media3)</h3>
            <p>Dedicated Android APK uses Jetpack Media3 hardware video compositing so 4 GB RAM Android phones do not crash trying to run WebAssembly FFmpeg or local AI weights.</p>
          </div>
          <div class="card">
            <h3>Windows Desktop (FFmpeg)</h3>
            <p>Standalone Windows installer renders burned-in H.264 MP4 (<code>yuv420p</code>, 720p/1080p/original) or muxes soft subtitle tracks alongside full offline Whisper + NLLB support.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Supported Subtitle &amp; Video Export Formats</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Format</th><th>Best For</th><th>Includes Styling / Timing</th></tr></thead>
            <tbody>
              <tr><td><strong>Burned-In MP4</strong></td><td>Instagram Reels, TikTok, YouTube Shorts, Facebook, LinkedIn</td><td>Hardcoded visual captions, bilingual RTL/LTR stack, karaoke highlights, safe margins</td></tr>
              <tr><td><strong>SRT (.srt)</strong></td><td>YouTube closed captions, Premiere Pro, DaVinci Resolve, CapCut</td><td>Millisecond timestamps, plain UTF-8 original / translated / bilingual lines</td></tr>
              <tr><td><strong>WebVTT (.vtt)</strong></td><td>HTML5 web video players, LMS courses, documentation portals</td><td>Millisecond timestamps with WebVTT header</td></tr>
              <tr><td><strong>ASS (.ass)</strong></td><td>Advanced FFmpeg / Aegisub styling &amp; RTL typography control</td><td>Font, color, outline, shadow, alignment, and bilingual styles</td></tr>
              <tr><td><strong>Plain Text (.txt)</strong></td><td>Scripts, study notes, blog articles, summaries</td><td>Clean timestamped or plain source + translation transcript</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Can I export both burned-in MP4 and an SRT file from the same project?",
        a: "Yes. Every project in Bayan Studio lets you render a burned-in MP4 locally and download SRT, VTT, ASS, or TXT subtitle files without re-running AI transcription.",
      },
      {
        q: "Why does MP4 rendering stay on my device instead of running on a cloud server?",
        a: "Rendering locally avoids uploading hundreds of megabytes of raw video, protects sensitive footage, prevents cloud video-render fees, and leverages hardware encoders already built into your browser, phone, or PC.",
      },
    ],
  },
  {
    slug: "languages",
    urlPath: "/languages/",
    crumbTitle: "Languages & Benchmarks",
    eyebrow: "HONEST MULTILINGUAL COVERAGE",
    title: "Supported Languages & Measured V6.3 AI Benchmarks | Bayan Studio",
    description:
      "Honest language support and measured V6.3 WER/CER results across Arabic MSA, Egyptian, Gulf, Levantine, Moroccan, Bengali, Urdu, Persian, and English.",
    h1: "Language Support & Measured V6.3 Benchmarks",
    lead:
      "We separate what we have actually benchmarked from general Whisper coverage, and we publish both strengths and weaknesses so you can choose the right AI engine for your language.",
    secondaryCta: { href: "/guides/arabic-dialect-ai-benchmark-2026/", label: "Read Benchmark Methodology" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Tested Priority Languages (V6.3 Reproducible Suite)</h2>
        <p>Benchmark dataset: 10 documented Edge Neural TTS clips (clean studio speech, 1 clip per variant) plus 1 multi-chunk 92.09-second Arabic clip. Real-world noisy audio will have higher WER than synthetic studio speech.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Language / Dialect</th><th>Code</th><th>Recommended ASR Engine</th><th>Best Measured WER (V6.3)</th><th>Known Limitation</th></tr>
            </thead>
            <tbody>
              <tr><td>Arabic (MSA Technical)</td><td><code>ar</code></td><td>Groq Whisper Turbo / Large-v3</td><td>0.0% WER</td><td>Numbers may normalize between digits and spelled words</td></tr>
              <tr><td>Arabic (MSA Historical)</td><td><code>ar-msa</code></td><td>Groq Whisper Large-v3</td><td>8.3% WER (2.0% CER)</td><td>Use Glossary for rare classical scholar names</td></tr>
              <tr><td>Egyptian Arabic</td><td><code>ar-eg</code></td><td>Gemini Transcribe (opt-in) / Cloudflare Turbo</td><td>11.8% (Gemini) · 23.5% (CF)</td><td>Gemini has no word-level timestamps; Whisper has higher colloquial WER</td></tr>
              <tr><td>Gulf Arabic</td><td><code>ar-sa</code></td><td>Groq Turbo / Cloudflare Turbo</td><td>6.2% WER (1.5% CER)</td><td>Fast regional idioms may need quick inline review</td></tr>
              <tr><td>Levantine Arabic</td><td><code>ar-lb</code></td><td>Groq Whisper Large-v3</td><td>31.2% WER (12.5% CER)</td><td>Turbo scored 62.5% WER — prefer Large-v3 for Levantine</td></tr>
              <tr><td>Moroccan Darija</td><td><code>ar-ma</code></td><td>Gemini Transcribe (opt-in) / Whisper Large-v3</td><td>12.5% (Gemini) · 25.0% (Whisper)</td><td>French/Amazigh loanwords benefit from manual review</td></tr>
              <tr><td>Bengali (Bangla)</td><td><code>bn</code></td><td>Gemini Transcribe (opt-in)</td><td>0.0% (Gemini) · 63.6%–81.8% (Whisper)</td><td>Whisper routes are currently weak on Bengali; opt in to Gemini</td></tr>
              <tr><td>Urdu</td><td><code>ur</code></td><td>Groq Turbo / Large-v3 / Cloudflare Turbo</td><td>7.1% WER (2.0% CER)</td><td>Select <code>ur</code> manually to avoid Urdu/Hindi auto-detect drift</td></tr>
              <tr><td>Persian (Farsi)</td><td><code>fa</code></td><td>Groq Turbo / Cloudflare Turbo</td><td>0.0% WER (0.0% CER)</td><td>Verify archaic or Arabic-borrowed scholarly phrases</td></tr>
              <tr><td>Arabic–English Code-Switch</td><td><code>auto</code></td><td>Auto-detect + inline edit</td><td>52.9% WER (with <code>ar</code> hint)</td><td>Forcing <code>ar</code> transliterates English terms into Arabic script</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Additional Whisper &amp; Translation Languages</h2>
        <p>Underlying Whisper Large-v3 and multilingual LLM translation engines also accept English, Turkish, Indonesian, Malay, French, Spanish, German, and dozens of additional languages, though only the ten variants above have been benchmarked end-to-end in Bayan Studio's V6.3 test suite.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio guarantee error-free transcription?",
        a: "No. Automated speech recognition varies significantly by dialect, microphone noise, speaking speed, and code-switching. Bayan Studio publishes measured benchmark error rates and provides a full inline editor, glossary, undo/redo, and single-segment AI re-translation so you can finalize accurate captions quickly.",
      },
    ],
  },
  {
    slug: "pricing",
    urlPath: "/pricing/",
    crumbTitle: "Pricing & Quotas",
    eyebrow: "TRANSPARENT FREE TIER & PLANNED PAID PLANS",
    title: "Pricing & Fair-Use Cloud AI Quotas | Bayan Studio",
    description:
      "Start free in Guest Mode (15 chunks/day) or with a free account (30 Cloud AI minutes/month). See transparent planned Creator and Pro tiers, BYOK support, and zero silent paid fallback.",
    h1: "Start Free Today — Transparent Quotas, Zero Surprise Billing",
    lead:
      "Guest Mode and Free Accounts are live right now with server-enforced fair-use limits. Paid Creator and Pro tiers are planned via Paddle (Merchant of Record) and are NOT yet accepting payments.",
    secondaryCta: { href: "/privacy/", label: "Read Privacy & BYOK Terms" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <div id="live-plan-banner" class="callout">
          <strong>Current Billing Status:</strong> Paid checkout is <strong>not active yet</strong> (pending Paddle Merchant of Record verification). Bayan Studio will never charge you silently or switch to a paid API fallback without your explicit action.
        </div>
        <div class="grid-2" id="pricing-grid">
          <div class="card">
            <span class="badge badge-live">Live Now</span>
            <h3>Guest Mode</h3>
            <div class="price">$0 <span>/ no account needed</span></div>
            <ul>
              <li><strong>15 Cloud AI chunks / day</strong> (server-enforced fair-use; up to 11 min/video)</li>
              <li>Groq Whisper + Cloudflare Workers AI failover</li>
              <li>Opt-in Gemini &amp; OpenRouter free routes</li>
              <li>Local browser projects (IndexedDB) &amp; local MP4/SRT/VTT/ASS export</li>
              <li>Bring Your Own Key (BYOK) supported</li>
            </ul>
            <div style="margin-top:16px;"><a class="btn btn-secondary" href="/studio/">Start as Guest</a></div>
          </div>
          <div class="card highlight">
            <span class="badge badge-live">Live Now</span>
            <h3>Free Account</h3>
            <div class="price">$0 <span>/ optional account</span></div>
            <ul>
              <li><strong>30 Cloud AI minutes / month</strong> (up to 30 chunks/day, resets 1st UTC month)</li>
              <li>Saved provider preferences &amp; custom scholarly glossary</li>
              <li>Up to 20 opt-in cloud-synced subtitle projects (&le;256 KB each; never video files)</li>
              <li>Usage dashboard, JSON data export &amp; self-service account deletion</li>
              <li>Unlimited local MP4 rendering &amp; BYOK support</li>
            </ul>
            <div style="margin-top:16px;"><a class="btn btn-primary" href="/studio/">Create Free Account in Studio</a></div>
          </div>
          <div class="card">
            <span class="badge badge-planned">Planned · Pre-Launch</span>
            <h3>Creator</h3>
            <div class="price">$9 <span>/ month ($84/yr planned)</span></div>
            <ul>
              <li><strong>300 dedicated Cloud AI minutes / month</strong> (up to 30 min/video)</li>
              <li>Priority Groq Whisper Large-v3 &amp; high-context translation</li>
              <li>Up to 100 cloud-synced subtitle projects (metadata only)</li>
              <li>Global tax-compliant checkout via Paddle (once approved)</li>
            </ul>
            <div style="margin-top:16px;"><a class="btn btn-secondary" href="/contact/">Join Creator Waitlist</a></div>
          </div>
          <div class="card">
            <span class="badge badge-planned">Planned · Pre-Launch</span>
            <h3>Pro Studio</h3>
            <div class="price">$24 <span>/ month ($228/yr planned)</span></div>
            <ul>
              <li><strong>1,200 dedicated Cloud AI minutes / month</strong> (up to 60 min/video)</li>
              <li>Batch workflow tools &amp; up to 500 synced subtitle projects</li>
              <li>Priority support &amp; shared glossaries</li>
              <li>Global tax-compliant checkout via Paddle (once approved)</li>
            </ul>
            <div style="margin-top:16px;"><a class="btn btn-secondary" href="/contact/">Join Pro Waitlist</a></div>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Bring Your Own Key (BYOK) &amp; Desktop Offline Mode</h2>
        <p>Need more than the free Cloud AI quota right now? You can enter your own Groq, Gemini, or OpenRouter API key inside Studio Settings (stored locally in your browser and forwarded only to your chosen provider per request), or run our Windows desktop build with local Whisper + NLLB weights completely offline.</p>
      </div>
    </section>`,
    extraScript: `<script>
(async function(){
  try {
    const res = await fetch("${API_ORIGIN}/v1/plans");
    if (!res.ok) return;
    const data = await res.json();
    const el = document.getElementById("live-plan-banner");
    if (el && data && data.billing_provider) {
      el.innerHTML = "<strong>Live API Status (" + data.billing_provider.toUpperCase() + "):</strong> " +
        (data.checkout_live ? "Paid checkout is active." : "Paid checkout is currently disabled (pre-launch). Guest (15 chunks/day) and Free Account (30 min/month) tiers are active now with zero surprise charges.");
    }
  } catch {}
})();
</script>`,
    faqs: [
      {
        q: "What happens when my free Cloud AI quota is exhausted?",
        a: "Bayan Studio stops Cloud AI requests cleanly with an explicit quota reset timestamp (midnight UTC for daily chunks, 1st of the month UTC for monthly account minutes) and offers three zero-charge alternatives: wait for reset, enter your own API key (BYOK), or switch to local offline inference on desktop/supported browsers.",
      },
      {
        q: "Can I use Bayan Studio without creating an account or entering a credit card?",
        a: "Yes. Guest Mode works immediately with no registration and no payment card. Creating a free account is completely optional and provides 30 tracked Cloud AI minutes/month plus up to 20 opt-in synced subtitle projects.",
      },
    ],
  },
  {
    slug: "privacy",
    urlPath: "/privacy/",
    crumbTitle: "Privacy & Data Handling",
    eyebrow: "TRANSPARENT ARCHITECTURE · ZERO HIDDEN UPLOADS",
    title: "Privacy, Security & AI Provider Data Handling | Bayan Studio",
    description:
      "Understand exactly what stays on your device, what compact audio chunks are sent to Cloud AI providers, opt-in Gemini consent, and account data export/deletion.",
    h1: "Privacy & AI Provider Data Handling",
    lead:
      "We distinguish clearly between local video processing and Cloud AI audio inference. We do not make blanket Zero Data Retention claims across providers with different policies.",
    secondaryCta: { href: "/docs/", label: "Read Technical Docs" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>What Stays Local vs. What Leaves Your Device</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Data Type</th><th>Where It Is Processed / Stored</th><th>Retention &amp; Control</th></tr></thead>
            <tbody>
              <tr><td><strong>Original Video File</strong></td><td>100% local on your device (browser memory, Android Media3, or Windows disk)</td><td>Never uploaded to Bayan Studio servers or cloud object storage.</td></tr>
              <tr><td><strong>Burned-In MP4 Export</strong></td><td>100% local rendering (WebCodecs / Media3 / FFmpeg)</td><td>Saved directly to your device downloads folder.</td></tr>
              <tr><td><strong>Extracted Audio Chunks (&le;60 s)</strong></td><td>Sent to your selected Cloud AI provider (or kept 100% local in Local AI mode)</td><td>Not stored in Bayan Studio databases; subject to the selected AI provider's policy below.</td></tr>
              <tr><td><strong>Saved Projects &amp; Subtitles</strong></td><td>Local browser IndexedDB by default; optional Cloudflare D1 sync only when logged in AND you explicitly enable Cloud Sync</td><td>Subtitle text/metadata only (&le;256 KB per project), strictly isolated per authenticated user ID.</td></tr>
              <tr><td><strong>Account Credentials &amp; Usage</strong></td><td>Cloudflare D1 (PBKDF2-SHA256 salted password hashes, hashed opaque session tokens, daily minute counters)</td><td>Export your full account JSON or permanently delete your account &amp; synced data anytime inside Studio Account Settings.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Provider-by-Provider AI Retention Disclosure</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Provider</th><th>Role</th><th>Default State</th><th>Published Data Handling</th></tr></thead>
            <tbody>
              <tr><td><strong>Cloudflare Workers AI</strong></td><td>ASR &amp; Translation (Failover / Manual)</td><td>Active</td><td>Zero Data Retention (ZDR) on Workers AI inference endpoints.</td></tr>
              <tr><td><strong>Groq Speech &amp; LLM API</strong></td><td>Primary ASR &amp; Translation</td><td>Active</td><td>Groq API terms state customer API inputs/outputs are not used to train models.</td></tr>
              <tr><td><strong>Google Gemini Free Tier</strong></td><td>Optional ASR &amp; Translation</td><td><strong>Disabled (Opt-In Only)</strong></td><td>Google's Free Tier terms permit using submitted content to improve Google products. Never used unless you check explicit consent.</td></tr>
              <tr><td><strong>OpenRouter Free Models</strong></td><td>Optional Text Translation Only</td><td><strong>Disabled (Opt-In Only)</strong></td><td>Free model endpoints may log prompts depending on upstream provider policy. Disabled unless you opt in.</td></tr>
              <tr><td><strong>Local On-Device AI</strong></td><td>Offline Desktop / Supported Browsers</td><td>Manual Mode</td><td>Zero network calls after model weights are cached locally.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Analytics &amp; Your Account Rights</h2>
        <p>Bayan Studio collects only minimal, privacy-safe aggregate funnel counts (such as homepage visits, studio launches, project creation, and MP4 export completions). Analytics events never include video names, transcripts, audio payloads, email addresses, or third-party ad trackers. Logged-in users can export all stored account JSON or permanently delete their account and synced projects directly from the Studio Account panel.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio ever silently send my audio to Google Gemini?",
        a: "No. Google Gemini Free and OpenRouter Free are strictly disabled by default and gated both in the frontend UI and on the Cloudflare Worker API behind an explicit opt-in consent header.",
      },
      {
        q: "How do I delete my Bayan Studio account and synced projects?",
        a: "Sign in to Bayan Studio, open Account Settings from the sidebar, optionally download a JSON export of your data, and click Delete Account Permanently. This cascades across your sessions, usage records, and cloud-synced subtitle metadata.",
      },
    ],
  },
  {
    slug: "docs",
    urlPath: "/docs/",
    crumbTitle: "Documentation & FAQ",
    eyebrow: "QUICKSTART, AI ROUTING, BYOK & NATIVE APPS",
    title: "Documentation & FAQ — Multi-AI Routing, Editing & Export | Bayan Studio",
    description:
      "Official Bayan Studio documentation covering quickstart workflow, multi-AI provider selection, subtitle editing, BYOK keys, accounts, and Windows/Android apps.",
    h1: "Bayan Studio Documentation & FAQ",
    lead:
      "Everything you need to transcribe, translate, edit, and export subtitled videos accurately across Web, PWA, Windows, and Android.",
    secondaryCta: { href: "/guides/", label: "Browse Editorial Guides" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Four-Step Studio Workflow</h2>
        <div class="grid-2">
          <div class="card">
            <h3>Step 1 — Import Video &amp; Pick Language</h3>
            <p>Drop an MP4, MOV, MKV, or WebM file into <a href="/studio/">/studio/</a>. Select the exact source language or Arabic dialect (such as <code>ar-msa</code>, <code>ar-eg</code>, <code>ar-sa</code>, <code>ar-lb</code>, <code>ar-ma</code>, <code>ur</code>, <code>fa</code>, or <code>bn</code>) rather than leaving Urdu or Arabic dialects on generic auto-detect.</p>
          </div>
          <div class="card">
            <h3>Step 2 — Choose Auto or Manual AI Routing</h3>
            <p><strong>Auto</strong> selects Groq Whisper for fast speech recognition + contextual translation with automatic Cloudflare failover. Open <em>Advanced AI Settings</em> to choose separate ASR and Translation providers, enable opt-in Gemini for Bengali/Egyptian/Moroccan, or enter your own BYOK key.</p>
          </div>
          <div class="card">
            <h3>Step 3 — Refine Captions &amp; Timing</h3>
            <p>Edit original text, English translation, or <code>0.01 s</code> timestamps inline. Split or merge cues, run Search &amp; Replace, manage Glossary replacements, undo/redo edits, or click <strong>Re-translate (AI)</strong> on any single cue without losing word timing or other manual edits.</p>
          </div>
          <div class="card">
            <h3>Step 4 — Style &amp; Export Locally</h3>
            <p>Pick Bilingual RTL, Documentary, YouTube, or Karaoke styling, preview live over your video, and export burned-in MP4 locally or download SRT, VTT, ASS, and TXT files.</p>
          </div>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Platform &amp; Account Reference</h2>
        <div class="grid-3">
          <div class="card">
            <h3>Web &amp; Installable PWA</h3>
            <p>Works directly at <a href="/studio/">bayan-studio.pages.dev/studio/</a> on desktop Chrome/Edge and modern Android browsers without downloading large local AI models.</p>
          </div>
          <div class="card">
            <h3>Windows &amp; Android Native Apps</h3>
            <p>Download standalone <code>v6.2.0</code> installers from <a href="${RELEASE_V62_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases</a>. Android uses native Media3 export for 4 GB RAM devices; Windows also supports fully offline Whisper + NLLB.</p>
          </div>
          <div class="card">
            <h3>Optional Accounts &amp; Sync</h3>
            <p>Guest Mode requires zero registration. Free accounts provide 30 tracked Cloud AI minutes/month and allow opt-in subtitle-metadata sync (up to 20 projects) across browsers while keeping videos local.</p>
          </div>
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "How do I translate Arabic videos to English subtitles in Bayan Studio?",
        a: "Open Bayan Studio, import your video, select your Arabic dialect (MSA, Egyptian, Gulf, Levantine, or Moroccan) and English target language, run Multi-AI transcription and translation, review proper names with the Glossary, and export a burned-in MP4 or SRT/VTT/ASS file.",
      },
      {
        q: "Which Arabic dialects are supported and tested?",
        a: "Modern Standard Arabic (MSA), Egyptian, Gulf, Levantine, and Moroccan Darija are all exposed in the Studio language selector and measured in our published V6.3 benchmark suite.",
      },
      {
        q: "Is Bayan Studio free, and how do fair-use limits work?",
        a: "Yes. Guest Mode includes 15 free Cloud AI chunks per day without registration, and an optional Free Account includes 30 Cloud AI minutes per month (resets on the 1st of each UTC month) plus up to 20 opt-in synced projects. You can also use your own API key (BYOK) or offline desktop mode anytime.",
      },
      {
        q: "Does Bayan Studio work on Android and Windows?",
        a: "Yes. You can use the Web/PWA Studio in any modern browser or install the standalone Windows x64 (.exe) and Android Media3 (.apk) packages from GitHub Releases.",
      },
      {
        q: "Does Bayan Studio upload my videos to the cloud?",
        a: "No. Your video file and final MP4 rendering stay local on your device. Only compact audio chunks (<=60 s) are sent to your chosen Cloud AI provider for speech recognition and translation—or zero bytes leave your device in Local AI desktop mode.",
      },
    ],
  },
  {
    slug: "guides",
    urlPath: "/guides/",
    crumbTitle: "Guides & Benchmarks",
    eyebrow: "EDITORIAL RESOURCE HUB",
    title: "Video Subtitling Guides & AI Dialect Benchmarks | Bayan Studio",
    description:
      "Practical guides and reproducible benchmarks for Arabic-to-English video translation, Arabic dialect ASR accuracy, and bilingual RTL/LTR caption styling.",
    h1: "Guides & Reproducible AI Caption Benchmarks",
    lead:
      "Evidence-based guides written from real engineering benchmarks and production video workflows — not generic AI marketing copy.",
    secondaryCta: { href: "/languages/", label: "View Language Matrix" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Featured Articles</h2>
        <div class="grid-3">
          <article class="card">
            <span class="badge badge-optin">Workflow Guide</span>
            <h3><a href="/guides/how-to-translate-arabic-video-to-english-subtitles/">How to Translate Arabic Video to English Subtitles Without Losing Meaning</a></h3>
            <p>Step-by-step workflow covering dialect selection, scholarly/Hijri glossary setup, inline re-translation, and local burned-in MP4 export.</p>
          </article>
          <article class="card">
            <span class="badge badge-live">Original Benchmark</span>
            <h3><a href="/guides/arabic-dialect-ai-benchmark-2026/">2026 Arabic Dialect &amp; South Asian AI Subtitle Benchmark (V6.3)</a></h3>
            <p>Measured WER, CER, script integrity, and 92-second chunk-boundary timing across Groq, Cloudflare AI, and opt-in Gemini Transcribe.</p>
          </article>
          <article class="card">
            <span class="badge badge-optin">Typography Guide</span>
            <h3><a href="/guides/bilingual-arabic-english-rtl-captions-guide/">Designing Clean Bilingual Arabic + English RTL Captions for Shorts &amp; Lectures</a></h3>
            <p>Font sizing, safe margins, reading-speed (CPS) targets, BiDi punctuation safety, and karaoke word-timing tips.</p>
          </article>
        </div>
      </div>
    </section>`,
    faqs: [],
  },
  {
    slug: "guides/how-to-translate-arabic-video-to-english-subtitles",
    urlPath: "/guides/how-to-translate-arabic-video-to-english-subtitles/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "Translate Arabic Video to English Subtitles",
    schemaType: "Article",
    eyebrow: "WORKFLOW GUIDE · UPDATED DECEMBER 2026",
    title: "How to Translate Arabic Video to English Subtitles Accurately | Bayan Studio",
    description:
      "A practical guide to translating Arabic lectures, interviews, and short clips into natural English subtitles using two-stage ASR, glossaries, and local MP4 export.",
    h1: "How to Translate Arabic Video to English Subtitles Without Losing Meaning",
    lead:
      "Most creators struggle with Arabic-to-English captions because direct audio-to-English models drop proper names, mistranslate Hijri dates, and hide the Arabic source text. Here is the two-stage workflow that fixes it.",
    secondaryCta: { href: "/arabic-to-english-subtitles/", label: "Explore Arabic→English Feature" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>1. Pick the Specific Arabic Variant First</h2>
        <p>Before running speech recognition, tell the engine whether the speaker uses Modern Standard Arabic (<code>ar-msa</code>), Egyptian (<code>ar-eg</code>), Gulf (<code>ar-sa</code>), Levantine (<code>ar-lb</code>), or Moroccan Darija (<code>ar-ma</code>). Dialect hints steer Whisper prompts and contextual LLM translation so regional idioms such as Egyptian <em>متشيلش هم</em> (&ldquo;Don't worry&rdquo;) or Moroccan <em>نوجدو</em> (&ldquo;produce/prepare&rdquo;) are not mistranslated literally.</p>

        <h2>2. Choose the Right ASR + Translation Pair</h2>
        <ul>
          <li><strong>MSA, Gulf &amp; Levantine:</strong> Use <strong>Groq Whisper Large-v3</strong> for ASR (31.2% Levantine WER vs 62.5% on Turbo in V6.3 testing) paired with Groq Qwen 3.8 or Cloudflare Llama 4 Scout for English translation.</li>
          <li><strong>Egyptian &amp; Moroccan Darija:</strong> Try <strong>Cloudflare Whisper Turbo</strong> or opt in to <strong>Google Gemini Transcribe</strong> for lower dialect WER, paired with <strong>Cloudflare Llama 4 Scout</strong> for strong colloquial English phrasing.</li>
          <li><strong>Heavy Arabic–English Code-Switching:</strong> Leave source language on <em>Auto-detect</em> so embedded English words are less likely to be transliterated into Arabic script.</li>
        </ul>

        <h2>3. Lock Names, Scholars, and Hijri Dates in Your Glossary</h2>
        <p>Open the Glossary panel and add domain terms before or after transcription (for example, <code>ابن تيمية = Ibn Taymiyyah</code>, <code>661 للهجرة = 661 AH</code>). When you edit any Arabic word inline, click <strong>Re-translate (AI)</strong> on just that segment — Bayan Studio keeps your existing word timestamps and leaves your manual edits on all other segments untouched.</p>

        <h2>4. Check Subtitle Pacing &amp; Export Locally</h2>
        <p>Aim for under 18–20 characters per second (CPS) on English lines so viewers can read comfortably on mobile screens. Split long cues using the Studio Split tool, verify timestamps to 0.01-second precision, and export either a burned-in MP4 directly on your device or SRT/VTT/ASS files for your NLE.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Should I use Whisper direct translation or separate Arabic ASR plus LLM translation?",
        a: "Separate Arabic ASR plus contextual LLM translation is usually better for educational, historical, and bilingual videos because you can verify the Arabic transcript, apply custom glossaries, and display bilingual RTL + LTR subtitles.",
      },
    ],
  },
  {
    slug: "guides/arabic-dialect-ai-benchmark-2026",
    urlPath: "/guides/arabic-dialect-ai-benchmark-2026/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "2026 Arabic Dialect AI Benchmark",
    schemaType: "Article",
    eyebrow: "ORIGINAL BENCHMARK DATA · V6.3 QA SUITE",
    title: "2026 Arabic Dialect & South Asian AI Subtitle Benchmark (V6.3) | Bayan Studio",
    description:
      "Reproducible V6.3 WER, CER, translation glossary recall, and 92-second multi-chunk timestamp boundary results across Groq, Cloudflare Workers AI, and Gemini.",
    h1: "2026 Arabic Dialect & South Asian AI Subtitle Benchmark",
    lead:
      "Full methodology and measured outputs from Bayan Studio's reproducible V6.3 benchmark comparing Groq Whisper Large-v3, Groq Turbo, Cloudflare Whisper Turbo, and opt-in Google Gemini Transcribe.",
    secondaryCta: { href: "/arabic-dialect-transcription/", label: "Dialect Feature Overview" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>Methodology &amp; Honest Dataset Disclosure</h2>
        <ul>
          <li><strong>Audio corpus:</strong> 10 controlled clean clips generated via Microsoft Edge Neural TTS voices (MSA Technical, MSA Historical with Hijri 661, Egyptian <code>ar-EG</code>, Gulf <code>ar-SA</code>, Levantine <code>ar-LB</code>, Moroccan <code>ar-MA</code>, Arabic–English code-switch, Bengali <code>bn-BD</code>, Urdu <code>ur-PK</code>, Persian <code>fa-IR</code>) plus a 92.09-second multi-chunk Arabic clip.</li>
          <li><strong>Scoring separation:</strong> ASR accuracy (WER/CER on normalized native script, <code>target_language=none</code>) is measured separately from English translation quality (5 reference Arabic cues + 6-term scholarly glossary via <code>/v1/translate-segments</code>).</li>
          <li><strong>Caveat:</strong> Clean synthetic TTS represents a best-case acoustic floor. Background music, reverberant rooms, and overlapping speakers will yield higher WER in real-world footage.</li>
        </ul>

        <h2>Part 1 — ASR Error Rates (Lower Is Better)</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Fixture</th><th>Groq Turbo WER</th><th>Groq Large-v3 WER</th><th>Cloudflare Turbo WER</th><th>Gemini Transcribe WER</th></tr>
            </thead>
            <tbody>
              <tr><td>MSA Technical</td><td>0.0%</td><td>0.0%</td><td>0.0%</td><td>14.3%</td></tr>
              <tr><td>MSA Historical (661 AH)</td><td>16.7%</td><td>8.3%</td><td>16.7%</td><td>16.7%</td></tr>
              <tr><td>Egyptian (<code>ar-eg</code>)</td><td>41.2%</td><td>35.3%</td><td>23.5%</td><td>11.8%</td></tr>
              <tr><td>Gulf (<code>ar-sa</code>)</td><td>6.2%</td><td>12.5%</td><td>6.2%</td><td>18.8%</td></tr>
              <tr><td>Levantine (<code>ar-lb</code>)</td><td>62.5%</td><td>31.2%</td><td>50.0%</td><td>37.5%</td></tr>
              <tr><td>Moroccan (<code>ar-ma</code>)</td><td>25.0%</td><td>25.0%</td><td>25.0%</td><td>12.5%</td></tr>
              <tr><td>Arabic–English Code-Switch</td><td>58.8%</td><td>52.9%</td><td>58.8%</td><td>52.9%</td></tr>
              <tr><td>Bengali (<code>bn</code>)</td><td>81.8%</td><td>63.6%</td><td>72.7%</td><td>0.0%</td></tr>
              <tr><td>Urdu (<code>ur</code>)</td><td>7.1%</td><td>7.1%</td><td>7.1%</td><td>429 RPM limit</td></tr>
              <tr><td>Persian (<code>fa</code>)</td><td>0.0%</td><td>8.3%</td><td>0.0%</td><td>429 RPM limit</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Part 2 — Multi-Chunk Timing Boundary Verification (92.09 s Clip)</h2>
        <p>Splitting a 92.09-second Arabic recording across the 60-second chunk boundary produced <strong>19 total subtitle segments</strong> (Chunk 0: 13 segments <code>0.00–60.00 s</code>; Chunk 1: 6 segments <code>61.64–91.06 s</code>) with <strong>0 timestamp overlaps</strong>, <strong>0 inverted or non-finite timestamps</strong>, and clean monotonic boundary alignment.</p>

        <h2>Key Engineering Takeaways</h2>
        <ol>
          <li>Multi-provider choice is essential: Groq Large-v3 dominates Levantine and MSA numerals, Cloudflare Llama 4 Scout excelled on Moroccan/Egyptian translation semantics, and opt-in Gemini Transcribe was the only engine with strong Bengali accuracy.</li>
          <li>Explicit language selection completely prevented Urdu→Devanagari script drift (0 Devanagari characters across all three Whisper routes).</li>
          <li>Arabic–English code-switching remains an active weakness when a single-language Arabic hint is forced; users should rely on Auto-detect or quick inline correction.</li>
        </ol>
      </div>
    </section>`,
    faqs: [],
  },
  {
    slug: "guides/bilingual-arabic-english-rtl-captions-guide",
    urlPath: "/guides/bilingual-arabic-english-rtl-captions-guide/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "Bilingual RTL Captions Guide",
    schemaType: "Article",
    eyebrow: "TYPOGRAPHY & READABILITY GUIDE",
    title: "Bilingual Arabic + English RTL Captions Best Practices | Bayan Studio",
    description:
      "Practical layout rules for vertical 9:16 Reels/Shorts and 16:9 lectures combining right-to-left Arabic captions with English translations.",
    h1: "Designing Clean Bilingual Arabic + English RTL Captions",
    lead:
      "Stacking two scripts on a phone screen gets cluttered fast unless typography hierarchy, BiDi directionality, and vertical safe zones are handled intentionally.",
    secondaryCta: { href: "/bilingual-rtl-captions/", label: "Explore Bilingual RTL Mode" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>1. Respect Platform Safe Zones</h2>
        <p>On 9:16 vertical videos (YouTube Shorts, Instagram Reels, TikTok), the bottom 20–24% is covered by captions, account handles, and action icons. Keep bilingual subtitle stacks centered inside the lower-middle third with generous horizontal padding so neither Arabic right-hand endings nor English endings clip.</p>

        <h2>2. Differentiate Script Hierarchy Visually</h2>
        <ul>
          <li>Give the primary reading language slightly higher luminance or accent color (for example, crisp off-white Arabic above warm gold or soft-white English, or vice versa for English-first audiences).</li>
          <li>Use a dedicated Arabic typeface such as <em>Noto Naskh Arabic</em> or <em>Cairo</em> paired with clean geometric sans-serif English so diacritics and connected strokes stay legible even after social-media video compression.</li>
          <li>Keep each cue concise (ideally 1–2 lines per language, &le;18 characters/second on English) by using Bayan Studio's Split Cue tool.</li>
        </ul>

        <h2>3. Isolate Bidirectional Punctuation &amp; Numbers</h2>
        <p>Mixing Hijri years (<code>661 AH</code>), English acronyms, and Arabic sentences inside one span can flip punctuation order. Keeping Arabic and English on separate directional tracks (<code>dir="rtl"</code> and <code>dir="ltr"</code>) guarantees stable punctuation across web preview, ASS subtitles, and burned-in MP4 renders.</p>
      </div>
    </section>`,
    faqs: [],
  },
  {
    slug: "changelog",
    urlPath: "/changelog/",
    crumbTitle: "Changelog",
    eyebrow: "RELEASE HISTORY · FACTUAL BUILD LOG",
    title: "Bayan Studio Changelog (V4 to V7) | Bayan Studio",
    description:
      "Factual release history of Bayan Studio from initial local PWA through mobile Cloud AI, multi-provider routing, V6.3 reliability benchmarks, and V7 accounts and SEO.",
    h1: "Bayan Studio Changelog",
    lead: "A factual log of shipped architecture, AI reliability, and product milestones.",
    secondaryCta: { href: RELEASE_V62_URL, label: "Native Releases on GitHub" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <div class="grid-2">
          <div class="card highlight">
            <span class="badge badge-live">V7.0 · December 2026</span>
            <h3>Public SaaS Foundation, Optional Accounts, Quotas &amp; SEO</h3>
            <ul>
              <li>Optional PBKDF2-SHA256 email accounts with Guest Mode preserved (15 chunks/day Guest, 30 min/month Free Account).</li>
              <li>Opt-in per-user D1 subtitle-metadata cloud sync (&le;256 KB/project) with strict user isolation, JSON export, and self-service account deletion.</li>
              <li>Server-enforced DB-driven plan quotas, Paddle Billing webhook HMAC-SHA256 readiness (checkout disabled pre-launch), and privacy-safe aggregate funnel analytics.</li>
              <li>15 crawlable static SEO/AEO landing pages, guides, pricing, privacy, changelog, live feedback form, sitemap, robots.txt, and IndexNow key.</li>
            </ul>
          </div>
          <div class="card">
            <span class="badge badge-live">V6.3 · December 2026</span>
            <h3>Multi-AI Selector, Timing Reliability &amp; Dialect Benchmarks</h3>
            <ul>
              <li>User-controlled AI Engine Selector separating ASR and Translation with Auto/Manual routing and explicit consent gates for Gemini and OpenRouter.</li>
              <li>Reproducible 10-fixture multilingual benchmark + 92s multi-chunk timing verification.</li>
              <li>Fixed <code>0.01 s</code> decimal timestamp editing, word-timing preservation, manual-edit retention on re-run, single-segment AI re-translation, and project rename/duplicate.</li>
            </ul>
          </div>
          <div class="card">
            <span class="badge badge-live">V6.0 – V6.2</span>
            <h3>Cloudflare Edge Backend &amp; Multi-Provider Routing</h3>
            <ul>
              <li>Deployed Cloudflare Worker API + D1 database with Groq primary ASR/MT and Cloudflare Workers AI ZDR failover.</li>
              <li>Shipped standalone Windows x64 (.exe) and Android Media3 (.apk) v6.2.0 native releases.</li>
            </ul>
          </div>
          <div class="card">
            <span class="badge badge-live">V4.0 – V5.2</span>
            <h3>Zero-Cost PWA, Cinematic Redesign &amp; Mobile Media3</h3>
            <ul>
              <li>Migrated from localhost-only server to public Cloudflare Pages PWA with WebCodecs local MP4 export.</li>
              <li>Resolved 4 GB RAM Android OOM crashes by shifting mobile inference off local WASM weights to Cloud AI + native Media3 export.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>`,
    faqs: [],
  },
  {
    slug: "contact",
    urlPath: "/contact/",
    crumbTitle: "Contact & Feedback",
    eyebrow: "BUG REPORTS, DIALECT REQUESTS & WAITLIST",
    title: "Contact, Bug Reports & Creator Waitlist | Bayan Studio",
    description:
      "Send bug reports, Arabic dialect feedback, feature requests, or Creator/Pro waitlist inquiries directly to Bayan Studio.",
    h1: "Contact & Product Feedback",
    lead:
      "Report a dialect accuracy issue, request a feature, share a bug report, or register interest in upcoming Creator/Pro tiers. Submissions are stored directly in our Worker feedback queue.",
    secondaryCta: { href: `${GITHUB_URL}/issues`, label: "Open a GitHub Issue" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <div class="grid-2">
          <div class="card">
            <h2>Send Feedback Directly</h2>
            <form id="v7-feedback-form" class="form-stack">
              <label>Category
                <select name="category" required>
                  <option value="general">General Product Feedback</option>
                  <option value="bug">Bug Report</option>
                  <option value="accuracy">Arabic / Multilingual Accuracy Issue</option>
                  <option value="feature">Feature / Language Request</option>
                  <option value="pricing">Creator / Pro Tier Waitlist &amp; Pricing</option>
                </select>
              </label>
              <label>Reply Email (optional)
                <input type="email" name="contact_email" placeholder="you@example.com" autocomplete="email" />
              </label>
              <label>Message
                <textarea name="message" rows="5" minlength="6" maxlength="1500" required placeholder="Describe the language, device, or feature you want us to improve..."></textarea>
              </label>
              <button type="submit" class="btn btn-primary" id="v7-feedback-submit">Submit Feedback</button>
              <div id="v7-feedback-status" class="form-status" role="status" aria-live="polite"></div>
            </form>
          </div>
          <div class="card">
            <h2>Other Channels</h2>
            <p>For reproducible technical bugs, native Windows/Android installer issues, or open-source code contributions, please use the GitHub repository.</p>
            <ul>
              <li><strong>Source &amp; Issues:</strong> <a href="${GITHUB_URL}/issues" target="_blank" rel="noopener noreferrer">github.com/ShuvoRahmanShuv/bayan-studio/issues</a></li>
              <li><strong>Native Releases:</strong> <a href="${RELEASE_V62_URL}" target="_blank" rel="noopener noreferrer">Windows (.exe) &amp; Android (.apk) v6.2.0</a></li>
              <li><strong>Privacy Requests:</strong> Use self-service JSON export or permanent account deletion inside <a href="/studio/">Studio Account Settings</a>, or submit a Privacy Question here.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>`,
    extraScript: `<script>
(function(){
  const form = document.getElementById("v7-feedback-form");
  const statusEl = document.getElementById("v7-feedback-status");
  const submitBtn = document.getElementById("v7-feedback-submit");
  if (!form || !statusEl || !submitBtn) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      category: String(fd.get("category") || "general"),
      contact_email: String(fd.get("contact_email") || "").trim(),
      message: String(fd.get("message") || "").trim(),
      page_path: "/contact/"
    };
    submitBtn.disabled = true;
    statusEl.className = "form-status";
    statusEl.textContent = "Sending...";
    try {
      const res = await fetch("${API_ORIGIN}/v1/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Submission failed (" + res.status + ").");
      statusEl.textContent = "Received. Thank you for helping improve Bayan Studio.";
      form.reset();
    } catch (err) {
      statusEl.className = "form-status error";
      statusEl.textContent = err instanceof Error ? err.message : "Could not send feedback right now.";
    } finally {
      submitBtn.disabled = false;
    }
  });
})();
</script>`,
    faqs: [],
  },
];

const NOT_FOUND_PAGE = {
  slug: "404",
  urlPath: "/404.html",
  crumbTitle: "Page Not Found",
  noindex: true,
  eyebrow: "HTTP 404",
  title: "Page Not Found | Bayan Studio",
  description: "The requested Bayan Studio page could not be found. Return to the homepage, Web Studio, pricing, or documentation.",
  h1: "Page Not Found",
  lead: "That URL does not exist on Bayan Studio. Use the links below to jump directly into the Web Studio, documentation, or language guides.",
  secondaryCta: { href: "/", label: "Return to Homepage" },
  bodyHtml: `
  <section class="section">
    <div class="wrap">
      <div class="grid-3">
        <div class="card"><h3><a href="/studio/">Web Studio</a></h3><p>Import a video, transcribe, translate, edit captions, and export burned-in MP4.</p></div>
        <div class="card"><h3><a href="/languages/">Languages &amp; Benchmarks</a></h3><p>Check measured V6.3 accuracy across Arabic dialects, Bengali, Urdu, and Persian.</p></div>
        <div class="card"><h3><a href="/docs/">Documentation &amp; FAQ</a></h3><p>Learn multi-AI routing, BYOK setup, and local export workflows.</p></div>
      </div>
    </div>
  </section>`,
  faqs: [],
};

function writeUtf8(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`dist directory not found at ${DIST_DIR}. Run vite build first.`);
  }

  // 1. Write shared SEO stylesheet
  writeUtf8(path.join(DIST_DIR, "seo.css"), SEO_CSS);

  // 2. Write every public SEO/AEO HTML page
  const sitemapUrls = [`${SITE_ORIGIN}/`];
  for (const page of PAGES) {
    const outPath = path.join(DIST_DIR, ...page.slug.split("/"), "index.html");
    writeUtf8(outPath, renderPage(page));
    sitemapUrls.push(`${SITE_ORIGIN}${page.urlPath}`);
  }

  // 3. Write custom 404.html
  writeUtf8(path.join(DIST_DIR, "404.html"), renderPage(NOT_FOUND_PAGE));

  // 4. Write robots.txt (blocking /studio/ app shell, allowing public SEO pages)
  const robotsTxt = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /studio/",
    "Disallow: /studio",
    "",
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
  writeUtf8(path.join(DIST_DIR, "robots.txt"), robotsTxt);

  // 5. Write valid XML sitemap.xml
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u, idx) => `  <url>
    <loc>${u}</loc>
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>${idx === 0 || u.endsWith("/pricing/") || u.endsWith("/changelog/") ? "weekly" : "monthly"}</changefreq>
    <priority>${idx === 0 ? "1.0" : u.includes("/guides/") ? "0.7" : "0.8"}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
  writeUtf8(path.join(DIST_DIR, "sitemap.xml"), sitemapXml);

  // 6. Write IndexNow verification key file (strictly UTF-8 key string, no extra whitespace/newlines)
  writeUtf8(path.join(DIST_DIR, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);

  console.log(
    `[generate_seo_pages] Generated ${PAGES.length} public pages + 404.html + seo.css + robots.txt + sitemap.xml (${sitemapUrls.length} URLs) + ${INDEXNOW_KEY}.txt`
  );
}

main();
