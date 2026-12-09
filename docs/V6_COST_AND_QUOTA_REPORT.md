# Bayan Studio v6 — Zero-Cost Economics & Free Quota Report

**Date:** 2026-12-09  
**Financial Policy:** **`$0.00 / month` forever** — zero credit cards on file, zero automatic billing, zero paid fallbacks, honest reporting of real shared free limits.

---

## 1. Monthly Infrastructure Cost Breakdown

| Layer | Service | Monthly Cost | Card Required? | Hard Free-Tier Protection |
|---|---|---:|:---:|---|
| **Source Code & Releases** | GitHub Free (`ShuvoRahmanShuv/bayan-studio`) | **`$0.00`** | No | Unlimited public repo + Release assets (`<= 2 GB`/file) |
| **Public Frontend & PWA** | Cloudflare Pages Free (`bayan-studio.pages.dev`) | **`$0.00`** | No | Unlimited static bandwidth & requests, 500 builds/month |
| **API Gateway & AI Router** | Cloudflare Workers Free (`bayan-studio-api.bayan-studio.workers.dev`) | **`$0.00`** | No | `100,000` req/day, `10 ms` CPU (I/O excluded), `128 MB` RAM |
| **Relational Database** | Cloudflare D1 Free (`bayan-studio-db`, APAC) | **`$0.00`** | No | `5 GB` storage (`500 MB`/DB), `5M` rows read/day, `100k` rows written/day; hard-rejects at cap until `00:00 UTC` |
| **Edge Rate-Limit Cache** | Cloudflare Workers KV Free (`QUOTA_KV`) | **`$0.00`** | No | `100k` reads/day, `1k` writes/day (conserved by storing high-write counters in D1) |
| **Object Storage (R2)** | **Intentionally Disabled** | **`$0.00`** | N/A | Disabled specifically because Cloudflare R2 requires a payment method & bills overages; user videos remain 100% on-device |
| **Primary Live Cloud AI** | Cloudflare Workers AI Free | **`$0.00`** | No | `10,000` Free Neurons/day; Worker hard-stops at **`9,200` Neurons/day** (`HTTP 429`) before hitting platform limit |
| **Optional High-Volume ASR** | Groq Speech API Free (via optional `GROQ_API_KEY`) | **`$0.00`** | No | `20 RPM`, `2,000 RPD`, `7,200` audio sec/hr, `28,800` audio sec/day; Worker guards at `26,000` sec/day (`HTTP 429` hard stop) |
| **Optional Opt-In Text MT** | Google Gemini Free (via optional `GEMINI_API_KEY` + user consent) | **`$0.00`** | No | Text-only fallback strictly gated on explicit consent; never touches audio |
| **Video Decoding & MP4 Rendering** | On-device (Android Media3 / WebCodecs / Desktop FFmpeg) | **`$0.00`** | No | Runs 100% on each user's hardware |
| **TOTAL RECURRING COST** | **Complete Full-Stack Platform** | **`$0.00 / mo`** | **None** | **Zero billing paths exist anywhere in stack** |

---

## 2. Measured Cloud AI Quota Consumption (Real Live D1 Telemetry)

Measured directly from live Cloudflare D1 `/v1/stats` during Phase 9 benchmarking (`30 s` + `180 s` + `4` concurrent Urdu clips = **`4.03` total audio minutes** across `8` requests):

- **Total Cloudflare Neurons Consumed:** **`255` Neurons** for `4.03` audio minutes (`@cf/openai/whisper-large-v3-turbo` ASR + `@cf/meta/llama-4-scout-17b-16e-instruct` contextual translation).
- **Measured Combined Burn Rate:** **`~63.3` Neurons / audio minute** (`~47` Neurons/min ASR + `~16.3` Neurons/min contextual JSON batch translation).
- **D1 Cross-Isolate Idempotent Retries:** **`0` Neurons** (`0.04 s` response from D1 `chunk_cache`).

---

## 3. Realistic Shared Public Daily Capacity Projections

Because all free cloud quotas belong to the application account and are shared across public users, Bayan Studio v6 honestly models real throughput rather than claiming "unlimited free AI":

| Video Length | Audio Chunks (`<= 60 s`) | Est. Cloudflare Neurons (`~63.3/min`) | Daily Capacity (Cloudflare Free Only: `9,200` guard) | Daily Capacity (+ Optional Free `GROQ_API_KEY`: `26,000 s/day` guard) |
|---|---:|---:|---:|---:|
| **30-second short / reel** | `1` | `~32` Neurons | **~285 shorts / day** | **~1,150+ shorts / day** |
| **3-minute video** | `3` | `~190` Neurons | **~48 videos / day** | **~190+ videos / day** |
| **10-minute lecture** *(within 11-min Worker cap)* | `10` | `~633` Neurons | **~14 lectures / day** | **~57+ lectures / day** |

### Fair-Share Guardrails Enforced in `worker/wrangler.toml`
- `DAILY_NEURON_BUDGET = "9200"` (leaves 800-Neuron buffer below Cloudflare's 10,000 Free Neuron hard stop; resets `00:00 UTC`).
- `MAX_JOB_DURATION_SEC = "660"` (11 minutes max per cloud job; longer videos guided to Desktop Local Mode).
- `MAX_SESSION_CHUNKS_PER_DAY = "40"` (~40 minutes of audio/day per anonymous user session).
- `MAX_IP_CHUNKS_PER_HOUR = "60"` (NAT-safe burst protection for shared mobile carrier/campus networks).
- **Graceful Exhaustion UX:** When daily capacity fills, the Worker returns `HTTP 429` (`user_status: "daily_free_capacity_exhausted"`) with exact `Retry-After` and `resets_at_utc` (`00:00 UTC`), while desktop users can immediately switch to **Local Desktop Offline Mode** (unlimited on their own PC).
