# Bayan Studio v8.3.0 — Customer Acquisition Pricing Strategy

**Date:** December 21, 2026  
**Version:** `8.3.0` (`versionCode 830`)  
**Status:** Implemented in Worker (`v8.3.0`), Web/Studio Preview (`v8-3-preview.bayan-studio.pages.dev`), Android (`830`), and Windows (`8.3.0`) — **Paid Billing Remains Disabled Pre-Launch (Zero Live Charges)**

---

## 1. Business Philosophy: Growth & Trust First

Bayan Studio v8.3.0 shifts away from restrictive monthly paywalls (`15 chunks/day` Guest / `30 min/month` Free Account and `$9/$24` planned subscriptions in v7–v8.2) toward a **customer-acquisition-first daily allowance model**:

- **Zero forced subscription:** Ordinary creators can caption, translate (including Arabic dialects and Bangla `bn-BD`), style, and export MP4 videos every single day without entering a credit card or subscribing.
- **Generous daily free usage:** Moving from `30 min/month` to **daily resetting allowances** multiplies usable free volume by **30×–60×** while keeping per-day bursts safe for shared infrastructure.
- **Meaningful optional Free Accounts:** Registering an optional free account doubles daily Cloud AI minutes (`30 → 60 min/day`), raises single-video length (`11 → 15 min`), unlocks 2 concurrent jobs, and adds up to **30 opt-in cloud-synced subtitle projects**, saved preferences, reusable caption styles, and personal glossaries — without crippling Guest Mode.
- **Ultra-affordable optional upgrades (Pre-Launch):** Planned Creator (`$2.99/mo`) and Pro Studio (`$5.99/mo`) tiers are **67%–75% cheaper** than v8.2 (`$9/$24`), and an optional **$1.99 one-time Pay-As-You-Go Credit Pack (300 minutes, never expires)** removes mandatory monthly subscriptions for occasional creators.
- **Zero dishonesty:** Neither the pricing page nor Studio makes fake "unlimited cloud" promises or advertises hosted allowances that the current `$0/month` free provider pool cannot sustain.

---

## 2. Exact Plan Matrix (100% Synchronized Across D1, API, Web, Studio, Android & Windows)

| Plan | Status | Price | Live Server-Enforced Daily Allowance | Scaling Target (Once Dedicated Pool Funded) | Monthly Fair-Use Cap | Max Video / Concurrency | Cloud Synced Projects | Local MP4 Export & BYOK |
|---|---|---:|---:|---:|---:|---|---:|---|
| **Guest (No Account)** | **Live Now** | `$0` (no sign-up) | **30 min/day** | Up to **150 min/day** | 900 min/mo | 11 min · 1 job | Local IndexedDB only | Unlimited on-device |
| **Free Account** | **Live Now** | `$0` forever | **60 min/day** | Up to **300 min/day** | 1,800 min/mo | 15 min · 2 jobs | Up to 30 opt-in (`<=256 KB`) | Unlimited on-device |
| **Credit Pack (One-Time)** | Planned (Pre-launch) | **`$1.99` one-time** | **300 min pack** (never expires) | Dedicated Groq pool | 300 min (no expiry) | 30 min · 2 jobs | Up to 50 opt-in | Unlimited on-device |
| **Creator** | Planned (Pre-launch) | **`$2.99/mo`** (`$26.99/yr`, −25%) | **150 min/day** | Dedicated Groq pool | 1,500 min/mo | 30 min · 2 jobs | Up to 150 opt-in | Unlimited on-device |
| **Pro Studio** | Planned (Pre-launch) | **`$5.99/mo`** (`$54.99/yr`, −24%) | **300 min/day** | Dedicated Groq pool | 3,600 min/mo | 60 min · 3 jobs | Up to 500 opt-in | Unlimited on-device |

> **Daily Reset Window:** Resets every day at **`00:00 UTC`**, which is **`06:00 AM BST` (Bangladesh Standard Time, `UTC+6`)**. Both Studio and `/pricing/` display the exact reset time in the visitor's local browser timezone alongside `06:00 AM BST`.

---

## 3. Why Live Free Caps Are 30/60 min/day Today (With 150/300 min/day Stored as Scaling Targets)

Per Section 5 of the v8.3 product mandate, we audited real 2026 provider limits before advertising numbers on `/pricing/` (full math in [INFRASTRUCTURE_CAPACITY_REPORT.md](./INFRASTRUCTURE_CAPACITY_REPORT.md)):

1. Current `$0/month` shared free infrastructure (Groq Free + Cloudflare Workers AI Free) yields **~192–505 combined translated audio minutes/day globally across ALL users**.
2. Advertising guaranteed `150 min/day` Guest and `300 min/day` Free Account on shared `$0` keys would collapse after **1–2 heavy users** and create broken promises.
3. Therefore, Bayan Studio v8.3.0:
   - Enforces **30 min/day (Guest)** and **60 min/day (Free Account)** in D1 `plan_daily_configs` today — genuinely generous for everyday creators (**60× more** than v8.2's `30 min/month`) while backed by a separate Layer-2 Global Shared Pool Guard.
   - Explicitly stores `target_daily_audio_minutes` (`150` Guest / `300` Free) in D1 `plan_daily_configs` so raising free tiers once paid Groq Developer capacity (`$0.04/hr` ASR) is funded requires a single database config update — with zero frontend code changes.
   - Discloses this honestly on `/pricing/` and offers **unlimited** local MP4 rendering, session-only **BYOK** (Bring Your Own Free Groq/Gemini/OpenRouter key), and **offline Windows Desktop Whisper + NLLB** right now.

---

## 4. Unit Economics of Optional Paid Tiers (Pre-Launch Verification)

Using verified 2026 paid inference rates (`Groq whisper-large-v3-turbo` at `$0.04/hr = $0.000667/min` + `Groq Qwen 3.8 / Llama 3.3` translation at `~$0.00038/min` = **`~$0.00105 / translated audio minute`**) and Paddle Merchant-of-Record processing fees (`5% + $0.50` per transaction):

| Tier | Gross Price | Paddle Fee (`5% + $0.50`) | Net Revenue | Worst-Case AI Cost (100% Fair-Use Cap) | Worst-Case Net Margin | Realistic Avg Usage AI Cost | Realistic Net Margin |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Credit Pack (`$1.99`, 300 min)** | `$1.99` | `$0.60` | `$1.39` | `$0.32` (300 min) | **`+$1.07` (+77%)** | `$0.21` (200 min) | **`+$1.18` (+85%)** |
| **Creator (`$2.99/mo`, 150/day · 1,500/mo)** | `$2.99` | `$0.65` | `$2.34` | `$1.58` (1,500 min) | **`+$0.76` (+32%)** | `$0.37` (350 min/mo) | **`+$1.97` (+84%)** |
| **Creator Annual (`$26.99/yr` = `$2.25/mo`)** | `$26.99/yr` | `$1.85/yr` | `$25.14/yr` (`$2.10/mo`) | `$18.90/yr` (18k min) | **`+$6.24/yr` (+25%)** | `$4.41/yr` (4.2k min) | **`+$20.73/yr` (+82%)** |
| **Pro Studio (`$5.99/mo`, 300/day · 3,600/mo)** | `$5.99` | `$0.80` | `$5.19` | `$3.78` (3,600 min) | **`+$1.41` (+27%)** | `$1.05` (1,000 min/mo) | **`+$4.14` (+80%)** |
| **Pro Annual (`$54.99/yr` = `$4.58/mo`)** | `$54.99/yr` | `$3.25/yr` | `$51.74/yr` (`$4.31/mo`) | `$45.36/yr` (43.2k min) | **`+$6.38/yr` (+12%)** | `$12.60/yr` (12k min) | **`+$39.14/yr` (+76%)** |

Every single optional paid tier remains **cash-flow positive even at 100% worst-case maximum utilization**, with **zero live checkout active** until Paddle Merchant-of-Record approval and explicit owner activation.
