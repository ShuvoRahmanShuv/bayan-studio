# Bayan Studio v8.3.0 — AI Infrastructure Capacity & Cost Report

**Audit Date:** December 21, 2026  
**Purpose:** Empirically evaluate whether current `$0/month` free infrastructure can sustain the requested **150 min/day (Guest)** and **300 min/day (Free Account)** targets, calculate exact unit costs, and specify an honest, sustainable rollout plan.

---

## 1. Verified 2026 Provider Quotas & Pricing

| Provider | Model | Free Tier Capacity (Account/Org-Wide) | Paid Rate (2026 Published) | Effective Cost / Audio Min | Privacy / Consent |
|---|---|---|---|---:|---|
| **Groq Speech API** | `whisper-large-v3-turbo` | **7,200 audio sec/day (`120 min/day`)** current standard free cap (`1,800 s/hr`, 10 RPM, 100 RPD; legacy org cap `26,000 s/day` = `433 min/day` guarded in `wrangler.toml`) | `$0.04 / audio hour` (Developer tier; 400k sec/hr, 10s min bill) | **`$0.000667 / min`** | API inputs not trained on (ZDR via GroqConsole) |
| **Groq Speech API** | `whisper-large-v3` | Same shared Groq free audio pool | `$0.111 / audio hour` | `$0.00185 / min` | Same as above |
| **Groq LLM Translation** | `qwen/qwen3.8-27b` / `llama-3.3-70b` | Free tier token/request caps (~1k RPD / 100k–500k TPD) | `~$0.59 / 1M in`, `~$0.79 / 1M out` (~350 in + 350 out tokens per audio min) | **`~$0.00038 / min`** | Same as above |
| **Cloudflare Workers AI** | `@cf/openai/whisper-large-v3-turbo` | **10,000 Neurons/day** total account-wide (guarded at **9,200** in `wrangler.toml`); `46.63 Neurons/min` | `$0.011 / 1,000 Neurons` | **`$0.00051 / min`** | **Verified Zero Data Retention (ZDR)** |
| **Cloudflare Workers AI** | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | Shares same 10,000 Neurons/day pool (`26,668 / 1M in`, `204,805 / 1M out` ≈ `~81 Neurons/min`) | `$0.011 / 1,000 Neurons` | **`~$0.00089 / min`** | **Verified Zero Data Retention (ZDR)** |
| **Google Gemini Free Tier** | `gemini-3.5-transcribe` / `flash-lite` | Free project RPM/RPD caps (subject to change) | Pay-as-you-go optional | Excluded from default pool | **Opt-In Only** (Google Free Tier permits product improvement) |
| **OpenRouter Free** | `:free` text LLMs (`openrouter/free`) | 50 RPD / 20 RPM (text-only; NO audio ASR) | N/A (`$0` allowlist enforced) | Text-only fallback | **Opt-In Only** |

### Combined Unit Cost Summary (Paid Dedicated Pool)
- **ASR only (Groq Turbo):** `$0.00067 / audio minute` (`$0.04 / hour`).
- **ASR + Contextual Translation (Groq Turbo + LLM):** **`~$0.00105 / translated audio minute`** (`~$0.063 / hour`).
- **Cloudflare Workers AI (ASR + Llama 3.3 70B):** `~127.6 Neurons/min` = **`~$0.00140 / translated audio minute`** (`~$0.084 / hour`).

---

## 2. Capacity Shortfall Proof on Current `$0/month` Free Infrastructure

- **Maximum Global Shared Free Pool Today (Groq Free + Cloudflare Free):**
  - Cloudflare Free (`9,200 Neurons / 127.6 Neurons/min`): **~72 translated audio min/day TOTAL** (or ~197 ASR-only min/day).
  - Groq Free (`7,200 s` standard to `26,000 s` legacy org cap): **120–433 audio min/day TOTAL**.
  - **Total Combined `$0/month` Global Capacity:** **~192 to 505 translated audio minutes/day across ALL users worldwide.**

> **Honest Verdict:** Current `$0/month` free provider keys **CANNOT sustainably guarantee 150 min/day per Guest and 300 min/day per Free Registered User**. Even **1 single user** consuming 300 min/day consumes **60%–155%** of the entire global free capacity for the day.

---

## 3. Scaling Cost Projections (Dedicated Paid Groq Pool @ `$0.00105 / translated min`)

Assuming **Realistic Active Creator Usage = 10 translated min/day** (e.g., 4–6 shorts or one 10-min lecture) vs. **Heavy Usage = 30 min/day** vs. **Worst-Case Saturation = 300 min/day per user**:

| Daily Active Users (DAU) | Realistic (10 min/day) Volume & Cost/mo | Heavy (30 min/day) Volume & Cost/mo | Worst-Case (300 min/day) Volume & Cost/mo | Fits `$0/mo` Free Pool? |
|---:|---:|---:|---:|---|
| **10 DAU** | 100 min/day · **`$3.15/mo`** | 300 min/day · `$9.45/mo` | 3,000 min/day · `$94.50/mo` | Yes (at <=10–30 min avg) |
| **100 DAU** | 1,000 min/day · **`$31.50/mo`** | 3,000 min/day · `$94.50/mo` | 30,000 min/day · `$945/mo` | **No** (exceeds free cap by 2×–5×) |
| **500 DAU** | 5,000 min/day · **`$157.50/mo`** | 15,000 min/day · `$472.50/mo` | 150,000 min/day · `$4,725/mo` | **No** |
| **1,000 DAU** | 10,000 min/day · **`$315/mo`** | 30,000 min/day · `$945/mo` | 300,000 min/day · `$9,450/mo` | **No** |
| **10,000 DAU** | 100,000 min/day · **`$3,150/mo`** | 300,000 min/day · `$9,450/mo` | 3,000,000 min/day · `$94,500/mo` | **No** (requires paid monetization) |

**Break-Even Coverage:** At 5% paid conversion across Creator (`$2.99/mo`, `~$1.97` net margin) and Pro (`$5.99/mo`, `~$4.14` net margin) + `$1.99` Credit Packs:
- At **1,000 DAU** (~6,000 MAU), ~300 paid subscribers / pack buyers generate **`~$700–$950/month` net margin**, easily covering realistic free-user inference costs (`~$315/month`) with healthy surplus!

---

## 4. Recommended Phased Capacity Rollout (Implemented in v8.3.0)

1. **Stage 1 — Live Today (`$0/mo` Infrastructure, Implemented in v8.3.0):**
   - Enforce **30 min/day Guest** and **60 min/day Free Account** server-side in D1 + **Global Shared Pool Fair-Use Guard** (hard stop at `9,200` CF Neurons / Groq daily budget — zero surprise bills, zero silent paid fallback).
   - Provide **unlimited** local MP4 rendering, session-only **BYOK**, and **Windows Desktop offline Whisper + NLLB** so heavy users never hit a wall.
2. **Stage 2 — Post-Paddle Launch (Once Revenue Covers `$35–$100/mo` Dedicated Groq Developer Pool):**
   - Activate `$1.99` Credit Pack, `$2.99/mo` Creator (`150 min/day`), and `$5.99/mo` Pro (`300 min/day`) on dedicated Groq Developer billing with hard monthly spend ceiling.
   - Optionally raise Free Account / Guest `daily_audio_minutes` in `plan_daily_configs` toward the `150 / 300 min/day` target once organic paid conversion funds the free pool safely.

---

## 5. V8.4.0 Capacity Protection & Circuit-Breaker Addendum

- **KV-Backed Provider Circuit Breakers (`worker/src/providers/circuitBreaker.ts`):** When Groq, Cloudflare Workers AI, opt-in Gemini, or opt-in OpenRouter returns `429` or sustained `5xx` errors, the Worker places that provider into a bounded cooldown window instead of burning retries and Worker CPU wall time on every user chunk.
- **Zero Paid Fallback Preserved:** All V8.4.0 failover paths and missing-segment translation recovery passes stay strictly inside verified `$0` / free-tier providers (`Groq` ↔ `Cloudflare Workers AI ZDR` ↔ explicit opt-in `Gemini Free` / `OpenRouter :free`). No paid API keys or metered cloud fallbacks are ever invoked automatically.
- **Scale Projections Unchanged:** The verified `10 / 100 / 500 / 1,000 / 10,000 DAU` projections above remain the authoritative baseline for V8.4.0 (`30 min/day` Guest and `60 min/day` Free Account enforced server-side with `06:00 AM BST` / `00:00 UTC` daily reset).
