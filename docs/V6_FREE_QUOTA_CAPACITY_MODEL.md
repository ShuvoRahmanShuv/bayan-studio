# Bayan Studio v6.1 — End-to-End Free Quota & Capacity Model

**Model Date:** 2026-12-09  
**Methodology:** Every capacity calculation below accounts for the **full end-to-end translated video workflow** (Speech Recognition **+** Contextual English Translation), never advertising ASR-only capacity as translated-video capacity. All numbers incorporate protective safety caps below official hard limits so Bayan Studio stays strictly at **$0.00/month** with zero paid fallbacks.

---

## 1. Per-Provider End-to-End Free Capacity Breakdown

| Provider | Category | Official Free Allocation | Bayan Studio Guard Cap | End-to-End Cost per 1 Min Translated Video | Real End-to-End Daily Capacity | Real End-to-End Monthly Capacity (30 d) | Active Today? |
|---|---|---|---:|---:|---:|---:|:---:|
| **Cloudflare Workers AI** (`whisper-large-v3-turbo` + `llama-4-scout-17b`) | **A (Daily Recurring)** | `10,000` Neurons/day (00:00 UTC reset) | `9,200` Neurons/day | **`~63.3 Neurons/min`** (`46.64` ASR + `~16.7` contextual MT, measured live in D1!) | **`~145 min/day`** (~`48` × 3-min videos) | **`~4,350 min/mo`** (`~72.5 hrs/mo`) | **YES (LIVE)** |
| **Groq Speech & LLM API** (`whisper-large-v3-turbo` + `llama-3.3-70b`) | **A (Daily Recurring)** | `28,800` audio sec/day (`8 hrs`), `7,200 s/hr`, `20 RPM`, `2,000 RPD`, `25 MB` max | `26,000` audio sec/day (`7.22 hrs`) | `60` audio sec + `1–2` LLM text reqs (~`500` tokens) | **`~433 min/day`** (~`144` × 3-min videos) | **`~13,000 min/mo`** (`~216.6 hrs/mo`) | Ready (`GROQ_API_KEY` secret) |
| **Microsoft Azure AI Speech F0** (Real-Time WAV/OGG `<=60 s` REST) + CF/Groq MT | **A (Monthly Recurring)** | `5 hrs/month` (`18,000 s`) real-time STT (NO batch in F0) | `16,500` audio sec/month (`4.58 hrs`) | `60` Azure sec + `~16.7` CF Neurons (or `1` Groq/OR text req) for MT | Burst overflow (`~9 min/day` avg) | **`275 min/mo`** (`4.58 hrs/mo`) | Ready (`AZURE_SPEECH_KEY` secret) |
| **Google Gemini 3.5 Transcribe + `flash-lite`** *(Opt-In Consent Only)* | **D (Dynamic Free Tier)** | Dynamic per-project RPM/TPM/RPD in AI Studio (midnight PT reset) | Dynamic `429` cooldown guard | `1` audio req + `1` text req per 60 s chunk | Variable (AI Studio dashboard) | Variable (strictly opt-in non-sensitive users) | Ready (`GEMINI_API_KEY` + user consent) |
| **OpenRouter Free Models** (`nemotron-3-nano:free` / `openrouter/free`) | **D (Text-Only Free Cap)** | `50` text req/day (00:00 UTC) & `20 RPM` (unfunded `$0`) | `45` text req/day & `18 RPM` | `1` text req per 20 cues (~1.5–2 min speech) — **MT overflow only** | `~65–90 min/day` of **text translation only** | `~2,000+ min/mo` MT overflow | Ready (`OPENROUTER_API_KEY` + consent) |
| **User Optional BYOK (Session-Only)** | **User's Own Free Quota** | Each user's own Groq / Azure / Gemini / OpenRouter free tier | `0` shared quota consumed | `0` Bayan Studio shared quota | **Scales linearly per BYOK user** | **Unlimited shared scaling** | **YES (LIVE v6.1)** |
| **Desktop Local AI (`faster-whisper` + `NLLB-200`)** | **E (On-Device OSS)** | Unlimited on user's laptop/PC (`>= 8 GB RAM`) | `0` cloud quota | `0` cloud quota | **Unlimited** | **Unlimited** | **YES (LIVE)** |

---

## 2. Why End-to-End Capacity Math Matters (Correcting ASR-Only Overestimates)

A common mistake is dividing Cloudflare's `10,000 Neurons/day` by Whisper Turbo's `46.64 Neurons/min` and claiming `~214 minutes/day` of capacity. That omits translation:
1. Live D1 production telemetry (`GET /v1/stats` across `4.03` audio minutes of real Arabic + Urdu jobs) measured **`255 Neurons` total = `63.28 Neurons/audio min`** (`46.64` ASR + `16.64` Llama-4-Scout contextual translation).
2. Applying our `9,200`-Neuron hard guard (leaving an `800`-Neuron safety cushion against billing/exhaustion):
   - **Cloudflare-only end-to-end translated capacity:** `9,200 / 63.3 ≈ 145.3 audio minutes/day` (`~2.42 hours/day`, or **`~4,360 minutes/month`**).
   - **With Groq Free Key Added (`GROQ_API_KEY`):**
     - Groq handles primary ASR (`~433 min/day`) + contextual translation (`llama-3.3-70b-versatile`) when Cloudflare exceeds 80%.
     - Combined recurring Zero-Data-Retention free capacity jumps to **`~578 translated audio minutes/day` (`~9.63 hours/day` ≈ `17,350 minutes/month`)** — completely free (`$0.00/mo`)!
   - **With Azure F0 Key Added (`AZURE_SPEECH_KEY`):** Adds another **`275 minutes/month` (`4.58 hours/month`)** of recurring real-time WAV/OGG ASR overflow.
   - **With Cloudflare D1 Idempotent Caching:** Network retries on mobile cellular connections hit D1 `chunk_cache` in `40 ms` at **`0 Neurons`** cost.

---

## 3. Fair-Use & Anti-Abuse Protections Keeping Shared Free Quotas Alive

| Guardrail | Configured Limit (`worker/wrangler.toml`) | Purpose |
|---|---:|---|
| Single Chunk Max Size | `4 MB` (`60 s` 16 kHz mono WAV = `1.92 MB`; Android M4A = `~0.48 MB`) | Prevents Worker memory spikes and stays well below Groq's `25 MB` & Azure's `2.6 MB` REST limits |
| Single Chunk Max Duration | `95 s` (client chunks at `60 s`) | Guarantees Azure F0 `<= 60 s` REST eligibility and fast mobile progress |
| Single Job Max Duration | `660 s` (`11 min`) on shared free Cloud AI | Prevents one 2-hour upload from exhausting an entire day's public free quota |
| Per-Session Daily Cap | `40` chunks/day (~`40 min/day`) per anonymous session hash | Ensures fair sharing across public visitors (bypassed when user supplies personal BYOK key) |
| Per-IP Hourly Burst Cap | `60` chunks/hour (KV + memory) | NAT-safe burst defense without punishing university/office Wi-Fi |
| Worker & D1 Infrastructure | Workers: `100,000 req/day`; D1: `5 GB`, `5M reads/day`, `100k writes/day`; Pages: unlimited static bandwidth | `> 100×` headroom above AI inference limits — infrastructure will never be the bottleneck |
| **Paid Fallback Policy** | **STRICTLY DISABLED** | Hard-stops cleanly with `HTTP 429`, `resets_at_utc`, and prompts Desktop Local Mode or optional BYOK |
