# Bayan Studio v6 — Complete Free Full-Stack Infrastructure Research

**Date:** 2026-12-09  
**Financial Constraint:** Strictly **`$0.00 / month`** — zero subscriptions, zero credit-card-required overage traps, zero surprise bills, zero dependency on a personal laptop.  
**Verification Basis:** Current official vendor pricing/limit documentation checked on 2026-12-09.

---

## 1. Candidate Evaluation Matrix

### A. Source Repository & Binary Distribution

| Platform | Free Allowance | Bandwidth / Size Limits | Commercial Use | Billing Risk | Verdict |
|---|---|---|---|---|---|
| **GitHub Free (Public Repo + Releases + Actions)** | Unlimited public repos, 2,000 Actions min/month, GitHub Releases up to 2 GB per individual asset file | No hard bandwidth cap for legitimate open-source release assets | Allowed | `$0` (no card needed) | **SELECTED** (`ShuvoRahmanShuv/bayan-studio` for source, CI, Windows `.exe`, signed Android `.apk`/`.aab`, `SHA256SUMS.txt`) |

### B. Frontend & Static Edge Hosting

| Platform | Free Allowance | Bandwidth / Requests | Builds / File Limits | Commercial Use | Payment / Overage Risk | Verdict |
|---|---|---|---|---|---|---|
| **Cloudflare Pages Free** | Unlimited static sites, unlimited static requests | **Unlimited bandwidth** (`$0` egress) | 500 builds/month, 1 concurrent build, 20,000 files/site, 25 MiB max file size | **Allowed** | Hard-stops on free tier; zero billing card required | **SELECTED** (`https://bayan-studio.pages.dev/`) |
| **Vercel Hobby** | 100 GB Fast Data Transfer, serverless functions | Hard-pauses on limit | 100 deploys/day | **PROHIBITED** (Hobby Terms restrict strictly to personal/non-commercial use) | Paused at cap | **REJECTED** (commercial/public product restriction) |
| **Netlify Free** | Monthly credit pool covering bandwidth/builds/functions | Credit-capped | Hard-pauses when credit pool exhausts | Allowed | Hard-pauses at cap | **Runner-up** (inferior to Cloudflare Pages unlimited static bandwidth) |
| **GitHub Pages** | 1 GB site size, 100 GB soft bandwidth/month | Soft cap | No custom edge headers (`_headers` / COOP+COEP needed for desktop WASM threads) | Allowed for docs/OSS | `$0` | **REJECTED** (no COOP/COEP headers for browser WebAssembly multi-threading) |

### C. Serverless Backend & API Gateway

| Platform | Free Allowance | CPU / Memory Limits | Sleep / Cold Start | Payment / Overage Risk | Verdict |
|---|---|---|---|---|---|
| **Cloudflare Workers Free** | **100,000 requests/day**, 50 subrequests/req | **10 ms CPU time/invocation** (I/O wait time for external AI API calls does **not** count as CPU!), **128 MB RAM** per isolate | **0 ms sleep** (always warm globally at edge, never hibernates) | Hard-stops at daily limit; `$0` no card required | **SELECTED** (`https://bayan-studio-api.bayan-studio.workers.dev`) |
| **Render / Railway / Koyeb Free** | Small containers / trial credits | 512 MB RAM | Sleeps after 15 min idle (30–60 s cold wake) or expires after trial | Trial credits expire | **REJECTED** (cold-start delays or expiring credits) |

### D. Relational Database (Jobs, Quotas, Analytics, Lightweight Subtitle Project Sync)

| Platform | Free Storage | Daily / Monthly Compute Limits | Sleep / Auto-Pause Behavior | Payment / Overage Risk | Verdict |
|---|---|---|---|---|---|---|
| **Cloudflare D1 Free** | **5 GB total** across account (500 MB max per DB, up to 10 DBs) | **5,000,000 rows read/day**, **100,000 rows written/day** | **Zero auto-pause** (native zero-latency binding directly inside Worker) | Hard-rejects queries at daily cap until 00:00 UTC; **no card required** | **SELECTED** (`bayan-studio-db` bound directly to `env.DB`) |
| **Supabase Free** | 500 MB Postgres + 1 GB Storage + 5 GB egress | 50k MAU, 2 active projects | **Auto-pauses after 7 days of inactivity** (breaks public site until manually restored) | No overage charge, pauses | **REJECTED** (7-day inactivity pause breaks unattended public apps) |
| **Neon Free** | 1 GB Postgres per project | 100 CU-hours/month (~400 active hrs at 0.25 CU) | Scales to zero after 5 min idle (cold wake latency); suspends if CU-hours run out | No overage charge, suspends | **Runner-up** (external HTTP/TCP hop vs in-process D1 binding) |

### E. Object / Media Storage (R2 vs Local-First Device Storage)

| Platform | Free Allowance | Egress | Payment Method & Overage Risk | Verdict |
|---|---|---|---|---|
| **Cloudflare R2** | 10 GB-month storage, 1M Class A ops, 10M Class B ops | `$0` egress | **REQUIRES VALID PAYMENT METHOD ON FILE** (KYC + billable overages if free tier exceeded) | **DISABLED / NOT ACTIVATED** (violates strict `$0` / zero-card / zero-overage policy) |
| **Supabase Storage Free** | 1 GB storage, 5 GB egress | 5 GB/month cap | Auto-pauses project after 7 days idle | **REJECTED** (1 GB / 5 GB cannot host public user videos anyway) |
| **Local-First Device Media + Static Demo Media on Pages** | User videos stay 100% on user's phone/PC; homepage demo clips hosted free on Cloudflare Pages (`<= 25 MiB`/file, unlimited bandwidth) | `$0` | **`$0` guaranteed forever** + stronger user privacy | **SELECTED ARCHITECTURE** |

### F. Domains & Supporting Services

| Layer | Candidate Selected | Free Limits & Zero-Cost Guarantee | Notes |
|---|---|---|---|
| **Public Subdomain + HTTPS + CDN** | `bayan-studio.pages.dev` + `bayan-studio-api.bayan-studio.workers.dev` | Unlimited SSL/TLS, global Anycast CDN, DDoS protection, `$0` forever, never expires | No expiring promotional domains (`.tk`/`.ml`/promo TLDs avoided) |
| **Rate Limit / Fast Edge Cache** | Cloudflare Workers KV Free + D1 Free | KV Free: 100,000 reads/day, 1,000 writes/day, 1 GB storage; D1 Free handles all high-write job/usage counters (100,000 writes/day!) | Moving high-write counters & idempotency from KV (1k writes/day) into **D1 (100k writes/day)** gives **100× more free daily write headroom**! |
| **Anti-Abuse** | Cloudflare Turnstile Free (optional server-side hook) | 1,000,000 assessments/month free | Pre-wired in `worker/src/index.ts`; activate via `TURNSTILE_SECRET_KEY` without forcing friction on low-traffic legitimate users |
| **Analytics & Error Monitoring** | Cloudflare D1 `daily_usage` + `jobs` aggregate telemetry (`/v1/stats`) | Stored inside D1 Free (zero third-party trackers, zero PII) | Tracks provider latency, success/error counts, audio minutes, and daily free quota remaining |

---

## 2. Final Recommended V6 Zero-Cost Stack

```text
GitHub (Source + Actions + Releases for Windows .exe & Signed Android .apk/.aab)
       │
       ▼
Cloudflare Pages Free (https://bayan-studio.pages.dev/ — Unlimited bandwidth, PWA, COOP/COEP)
       │  HTTPS JSON / Chunked Audio (videos NEVER leave user device)
       ▼
Cloudflare Workers Free (https://bayan-studio-api.bayan-studio.workers.dev — 100k req/day, 0 ms sleep)
       ├── Cloudflare D1 Free (`bayan-studio-db` — 5 GB, 5M reads/day, 100k writes/day, 0 auto-pause)
       ├── Cloudflare KV Free (`QUOTA_KV` — fast edge rate-limit read cache)
       ├── Cloudflare Workers AI Free (10,000 Neurons/day, Zero Data Retention)
       ├── Groq Speech API Free (optional `GROQ_API_KEY`: 2,000 RPD, 28,800 audio sec/day)
       └── Google Gemini Free (optional `GEMINI_API_KEY`: STRICTLY explicit-consent text translation only)
       
(Cloudflare R2 intentionally DISABLED because it requires a credit card & bills overages;
 all user videos remain 100% local and render locally via Android Media3 / WebCodecs / Desktop FFmpeg.)
```
