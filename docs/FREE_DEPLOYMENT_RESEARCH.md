# Bayan Studio — Free Public Deployment Research & Provider Evaluation

**Objective:** Operate Bayan Studio worldwide (Public Website, Installable PWA, Windows Desktop App, Android App) at **\$0.00 / month**, with **zero credit card requirements**, **zero paid AI APIs**, **zero paid servers**, and **zero surprise overage bills**.

Every provider limitation below was verified against current official provider documentation before selecting the production architecture.

---

## 1. Static Website & PWA Hosting Comparison

Because Bayan Studio v4 moves AI speech recognition, translation, caption editing, and MP4 video burn-in directly onto each user's device, the public web host only needs to serve static assets (`HTML`, `JS`, `CSS`, Web Workers, PWA manifest, icons, service worker).

| Provider | Monthly Cost | Bandwidth Limit | Storage / Asset Limits | Build Limits | Custom `_headers` (COOP/COEP for SharedArrayBuffer / WASM Threads) | Sleep Behavior | Commercial Use Permitted? | Credit Card Required? | Over-Limit Behavior |
|---|---:|---|---|---|---|---|---|---|---|
| **Cloudflare Pages (Free) ★ RECOMMENDED** | **\$0** | **Unlimited** static bandwidth & requests | 20,000 files / site; **25 MiB max per file** | **500 builds/month**, 1 concurrent, 20 min/build | **Yes** (`_headers` file natively sets `Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless` / `require-corp`) | **Never sleeps** (global edge CDN) | **Yes** | **No** | Static traffic has no hard cap; Pages Functions (not used by Bayan Studio) cap at 100k req/day |
| **GitHub Pages (Free)** | **\$0** | **100 GB/month** *(soft limit)* | 1 GB repo / site soft limit; 100 MiB/file | 10 builds/hour; GitHub Actions 2,000 min/mo (unlimited on public repos) | **No** native custom HTTP headers (requires `coi-serviceworker` workaround or single-threaded WASM fallback) | **Never sleeps** (Fastly CDN) | **No** — strictly prohibited for commercial sites/SaaS | **No** | Soft limit: email warning or HTTP `429` rate limit (no surprise bill) |
| **Netlify (Free)** | **\$0** | **~100 GB/month** (300 credit pool; 20 credits/GB) | 100 GB bandwidth equivalent | Draws from same 300 credit pool | **Yes** (`_headers` / `netlify.toml`) | **Never sleeps** | **Yes** | **No** | **Hard pause** until next calendar month (no auto-charge) |
| **Vercel (Hobby Free)** | **\$0** | **100 GB/month** Fast Data Transfer | 100 GB transfer; 1M edge requests | 100 deployments/day | **Yes** (`vercel.json`) | **Never sleeps** | **No** — Hobby tier is strictly personal/non-commercial | **No** | Hard pause / restriction until cycle resets |

### Verdict on Web Hosting
- **Primary Choice: Cloudflare Pages Free** (`*.pages.dev`, e.g., `bayan-studio.pages.dev`). It is the only mainstream provider offering **unlimited static bandwidth**, **commercial-use eligibility**, **native `_headers` support for Cross-Origin Isolation** (enabling multi-threaded ONNX Runtime Web WASM and WebGPU smoothly), and **zero payment card requirement**.
- **Secondary Free Mirror (Open-Source Documentation / Fallback):** **GitHub Pages** (`https://<username>.github.io/<repo>/`) works automatically from a public repository with zero extra account setup and zero card requirement, provided Bayan Studio stays a free open-source community project (non-commercial) and gracefully runs single-threaded WASM or `coi-serviceworker` when custom headers are absent.

---

## 2. Serverless Compute & Object Storage (Why We Reject Paid/Card-Gated Tiers)

| Service | Free Allowance | Critical Constraint / Disqualifier | Decision for Bayan Studio |
|---|---|---|---|
| **Cloudflare Workers (Free)** | 100,000 req/day, **10 ms CPU time** per request, 128 MB RAM | **10 ms CPU cannot run Whisper, NLLB, or FFmpeg** — strictly edge routing only | **Not needed** — zero server logic required |
| **Cloudflare R2 (Free Tier)** | 10 GB storage, 0 egress | **Officially requires a credit card / payment method on file** because overages auto-bill pay-as-you-go | **REJECTED** — violates zero-payment-method rule |
| **Render / Railway / Fly.io / Heroku Free Tiers** | Either discontinued, sleep after 15 min, 512 MB RAM cap, or require card | Cannot run Whisper (`~1–2 GB` RAM) or FFmpeg video encoding for multiple public users reliably at \$0 | **REJECTED** — client-side AI eliminates central compute completely |

---

## 3. Free AI Model & Binary Distribution Platforms

| Platform | Monthly Cost | Storage / File Size Limit | Bandwidth / Egress | Credit Card Required? | Role in Bayan Studio |
|---|---:|---|---|---|---|
| **Hugging Face Hub (Public Repos) ★** | **\$0** | Generous free public model hosting (no strict small cap; rate limits apply per 5-min window) | **Free CDN egress** (directly fetched by user's browser and cached in Cache API / IndexedDB) | **No** | Hosts quantized ONNX models (`onnx-community/whisper-tiny`, `whisper-base`, `whisper-small`, `whisper-large-v3-turbo`, `Xenova/opus-mt-ar-en`, `Xenova/nllb-200-distilled-600M`) |
| **GitHub Releases (Public Repo) ★** | **\$0** | **Up to 2 GiB per release asset**; up to 1,000 assets per release; no total cap | **Unlimited free download bandwidth** | **No** | Distributes `BayanStudio-Setup.exe` (Windows Desktop), `BayanStudio-Android.apk` (direct Android install), and `BayanStudio-Android.aab` (future store bundle) |
| **Google Play Console** | **\$25 one-time** | 200 MB AAB base limit | Free | **Yes (credit/debit card required; no prepaid cards; 12 testers × 14 days rule for personal accounts)** | **NOT USED** — violates \$0 requirement; replaced by **Installable PWA + Signed GitHub Releases APK** |

---

## 4. Recommended Zero-Cost Architecture

```text
                       ┌─────────────────────────────────────────────┐
                       │     Cloudflare Pages Free (*.pages.dev)     │
                       │  Static Vite SPA + PWA + Web Workers + SW   │
                       │  Cost: $0 | Bandwidth: Unlimited | No Card  │
                       └──────────────────────┬──────────────────────┘
                                              │ HTTPS (static bundle only)
        ┌─────────────────────────────────────┼─────────────────────────────────────┐
        ▼                                     ▼                                     ▼
┌───────────────────────┐        ┌────────────────────────┐            ┌──────────────────────────┐
│  Public Web & PWA     │        │  Windows Desktop App   │            │  Android App (Capacitor) │
│  (Chrome/Edge/Mobile) │        │  BayanStudio-Setup.exe │            │  BayanStudio-Android.apk │
│                       │        │                        │            │                          │
│ • Audio: WebAudio API │        │ • Embedded Electron    │            │ • Native file/gallery    │
│ • ASR: Transformers.js│        │   window (zero CMD!)   │            │   video import & Share   │
│   (WebGPU / WASM)     │        │ • Built-in ONNX AI OR  │            │ • On-device ONNX AI      │
│ • MT: Opus-MT / NLLB  │        │   auto-managed local   │            │   (Lightweight/Balanced) │
│ • Burn-In: WebCodecs  │        │   Python CTranslate2 + │            │ • Canvas/WebCodecs MP4   │
│   + Canvas HarfBuzz   │        │   FFmpeg QSV sidecar   │            │   + native file export   │
│   + mp4-muxer         │        │ • Distributed free via │            │ • Distributed free via   │
└───────────┬───────────┘        │   GitHub Releases      │            │   GitHub Releases        │
            │                    └───────────┬────────────┘            └────────────┬─────────────┘
            │ First-run model download only  │                                      │
            └────────────────────────────────┼──────────────────────────────────────┘
                                             ▼
                       ┌─────────────────────────────────────────────┐
                       │       Hugging Face Hub Public CDN ($0)      │
                       │  Cached permanently in browser Cache API /  │
                       │  IndexedDB or local disk — 100% offline     │
                       └─────────────────────────────────────────────┘
```

**Why This Architecture Guarantees \$0 Forever:**
1. **Zero Video Uploads:** User videos never touch any developer server — bandwidth cost per user video is literally **0 bytes**.
2. **Zero Central GPU/CPU Bills:** Every user's own laptop or phone executes Whisper, translation, and H.264 MP4 rendering locally.
3. **Zero Credit Card Risk:** Neither Cloudflare Pages Free, GitHub Pages, GitHub Releases, nor Hugging Face Hub require a payment method.
