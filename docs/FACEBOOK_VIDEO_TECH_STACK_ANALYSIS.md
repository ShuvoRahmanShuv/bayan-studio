# Bayan Studio v6 — Facebook Reference Reel Tech Stack Analysis

**Date:** 2026-12-09  
**Reference URL:** `https://www.facebook.com/share/r/1Eydnt2GYb/` (resolved publicly to `https://www.facebook.com/reel/1448104274115173`)  
**Inspection Method:** Direct public browser inspection (no login bypass; Facebook's 7 comments remained login-gated and were not accessed; full video overlays, burned-in captions, public caption text, and Facebook's AI summary were directly observed).

---

## 1. Directly Observed Findings From the Facebook Reel

- **Creator:** Sohail Jafri (Public Reel)
- **On-Screen Headline:** *"Run your website for FREE (with these 4 tools)"* -> closing banner `= $0/month`
- **Core Ecosystems Presented (4 ecosystems across 7 architectural slots):** **GitHub**, **Cloudflare**, **Groq**, and **Google Gemini**

| Slot # | On-Screen Prompt | Service Shown in Reel | Directly Observed Caption / Overlay Detail |
|---:|---|---|---|
| 1 | `1. Repository?` | **GitHub** | `"connect your code with GitHub"` |
| 2 | `2. Front-end?` | **Cloudflare Pages** | Frontend hosting slot |
| 3 | `3. Back-end?` | **Cloudflare Workers** | `"use Cloudflare Worker"` |
| 4 | `4. Database?` | **Cloudflare D1** | `"use Cloudflare D1"` |
| 5 | `5. Storage?` | **Cloudflare R2** | Object / file storage slot |
| 6 | `6. Domain & security?` | **Cloudflare DNS** | `"for your domain management and security"` |
| 7 | `7. AI models?` | **i. Groq**, **ii. Gemini**, **iii. Cloudflare AI** | `"use Groq Gemini or Cloudflare AI which give you access to these models"` |

### AI Models Named in the Reel Overlay & Caption
- **10-Row Video Overlay (`Model | Available on`):**
  - **Gemini API:** `Gemini 3.8 Flash`, `Gemini 3.6 Flash`, `Gemini 3.5 Flash-Lite`, `Gemma 4 31B`
  - **Groq & Cloudflare:** `Qwen 3.8 27B`, `GPT-OSS 120B`, `GPT-OSS 20B`
  - **Cloudflare AI:** `Llama 4 Scout`, `NVIDIA Nemotron 3 120B`, `Mistral Small 3.1 24B`
- **Additional Models Listed in the Post Caption:** `Gemini 3.1 Flash-Lite`, `Gemini 3 Flash Preview`, `Gemini 2.5 Flash-Lite`, `Gemma 4 26B A4B`, `Llama 3.3 70B`, `Qwen3 30B`, `DeepSeek R1 Distill Qwen 32B`, `GLM 4.7 Flash`, `Qwen2.5 Coder 32B`, `QwQ 32B`.
- **Demonstration vs Production Reality:** The reel is a **high-level architectural checklist/teaser**, not an end-to-end production guide. It shows zero Wrangler configuration, zero secret management, zero D1 schema, zero quota/rate-limit enforcement, zero audio/video speech models, and zero billing/privacy caveats.

---

## 2. Independently Verified Provider Reality (Official Docs Check)

Cross-checking every single item from the reel against current official vendor documentation revealed five critical production realities omitted by the reel:

| Reel Claim | Independently Verified Official Reality | Impact on Bayan Studio v6 |
|---|---|---|
| **GitHub + Cloudflare Pages + Workers + D1 = `$0/month`** | **Verified true.** GitHub public repos + Releases are `$0`. Cloudflare Pages Free has unlimited static bandwidth (`$0`). Workers Free gives `100,000` req/day, `10 ms` CPU time (I/O wait excluded), `128 MB` RAM, `0 ms` sleep. D1 Free gives `5 GB` storage (`500 MB`/DB), `5M` reads/day, `100k` writes/day, zero auto-pause, hard-stopped with **no payment card required**. | **Adopted in full** for Bayan Studio v6 (`ShuvoRahmanShuv/bayan-studio` + `bayan-studio.pages.dev` + `bayan-studio-api.bayan-studio.workers.dev` + live D1 `bayan-studio-db`). |
| **Cloudflare R2 = `$0/month`** | **Caveat omitted in reel:** R2 offers 10 GB/mo free allowance with `$0` egress, **BUT requires a valid payment method on file to activate and bills overages**. | **Intentionally DISABLED in Bayan Studio v6.** Keeping user videos 100% on-device guarantees `$0` forever with zero card and stronger privacy. |
| **Cloudflare DNS = free domain** | **Clarification:** Cloudflare DNS manages DNS/TLS/DDoS for free, but does **not** grant a free custom TLD domain (`.com`/`.io` still costs registrar renewal fees). | **Use permanent free `*.pages.dev` and `*.workers.dev` HTTPS subdomains** (never expire, `$0` forever, full TLS + CDN). |
| **AI Models = LLMs only (`Llama 4 Scout`, `Gemini`, `Qwen`, `GPT-OSS`)** | **Gap for video captioning:** Text LLMs cannot produce forced/word-level speech timestamps from video audio on their own. Speech-to-text requires hosted Whisper ASR (`@cf/openai/whisper-large-v3-turbo` on Cloudflare Workers AI; `whisper-large-v3-turbo` / `whisper-large-v3` on Groq — note Groq `whisper-large-v3-turbo` supports transcription only, while `whisper-large-v3` supports both transcription and direct English translation). | **Bayan Studio v6 combines Speech ASR + Contextual LLM Translation:** `@cf/openai/whisper-large-v3-turbo` (or Groq `whisper-large-v3-turbo`) for word-timed transcripts + `@cf/meta/llama-4-scout-17b-16e-instruct` (which the reel also highlighted on Cloudflare!) / Groq `llama-3.3-70b-versatile` for dialect-accurate contextual translation. |
| **Use Gemini Free Tier freely alongside Cloudflare & Groq** | **Privacy warning omitted in reel:** Google's Gemini API Free Tier terms permit Google to review submitted content and use it to train/improve products outside EEA/UK. By contrast, Cloudflare Workers AI enforces Zero Data Retention with no model training, and Groq contractually does not train on API inputs (with a self-serve ZDR toggle). | **Strict Privacy Routing:** Default audio & translation stay on Zero-Data-Retention providers (Cloudflare Workers AI / Groq). Gemini Free is **never** sent audio and is gated strictly as an opt-in text-only translation fallback requiring explicit user consent. |

---

## 3. Bayan Studio v6 Architectural Recommendations Adopted

1. **Adopt the reel's strongest core stack:** `GitHub` (code + Actions + Releases) + `Cloudflare Pages Free` (global frontend + PWA) + `Cloudflare Workers Free` (edge API gateway) + `Cloudflare D1 Free` (durable SQLite database for jobs, quotas, cross-isolate idempotency, telemetry, and lightweight subtitle metadata sync).
2. **Add real speech-to-subtitle engineering missing from the reel:** Pair hosted Whisper ASR (`@cf/openai/whisper-large-v3-turbo` / Groq `whisper-large-v3-turbo`) with contextual dialect LLM translation (`@cf/meta/llama-4-scout-17b-16e-instruct` -> `@cf/meta/m2m100-1.2b` / Groq `llama-3.3-70b-versatile`) behind a modular AI Routing Engine (`worker/src/providers/`).
3. **Protect shared free quotas strictly:** Enforce daily free Neuron and audio-second ceilings in D1, per-session daily chunk limits, NAT-safe hourly IP burst limits, idempotent retries, and zero paid fallbacks.
4. **Eliminate billing traps:** Disable Cloudflare R2 (avoiding credit-card requirement and overage exposure) and perform all video decoding/rendering locally via Android Media3 hardware pipelines, WebCodecs, and Windows desktop local engines.
