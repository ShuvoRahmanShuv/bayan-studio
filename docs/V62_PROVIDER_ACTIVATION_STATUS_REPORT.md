# Bayan Studio v6.2 — Multi-Provider Activation, Live Validation & Security Audit Report

**Activation & Verification Date:** 2026-12-09  
**Live Production Worker:** `https://bayan-studio-api.bayan-studio.workers.dev` (`API_VERSION = "6.2.0"`, `Version ID: 3e9a4691-a09c-412f-8262-e351f65e2b8d`)  
**Live Production Website:** `https://bayan-studio.pages.dev/` & `/studio/`  
**Encrypted Cloudflare Worker Secrets Bound:** `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (stored strictly in Cloudflare Worker Secrets vault; `0` secrets in source, `.env`, Git, frontend bundles, D1, or KV).

---

## 1. Final Provider Activation Status Matrix (Strictly Evidence-Based)

Per the V6.2 activation standard, no provider is marked **ACTIVE** unless real live inference through the deployed Worker succeeded.

| Provider | Production Status | Role in Router | Verified Live Models | Measured Live Validation (2026-12-09, Arabic MSA Fixture) | Free Quota & Guardrails | Privacy / Consent Policy |
|---|---|---|---|---|---|---|
| **Groq Speech & LLM API** (`groq_speech_api`) | **ACTIVE (PRIMARY)** | Default Primary ASR + Overflow Contextual MT | `whisper-large-v3-turbo`, `whisper-large-v3`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` *(Note: `llama-3.3-70b-versatile` retired on Groq)* | • `v3-turbo` transcribe + MT: **`HTTP 200`**, `4.87 s` worker, `2` segs, **`21` word stamps**, exact Arabic & English<br>• `v3` transcribe + MT: **`HTTP 200`**, `4.86 s` worker, `2` segs, **`23` word stamps**, 100% exact spelled-out Arabic (`ستمائة وواحد وستين`)<br>• `v3` direct `/audio/translations`: **`HTTP 200`**, **`618 ms`** worker, `2` segs (segment timestamps only; Turbo strictly blocked from `/translations`)<br>• `openai/gpt-oss-120b` MT: **`HTTP 200`**, **`1.20 s`**, scholarly English | Verified live headers: `2,000 req/day`, `7,200 audio sec/hr`, `28,800 audio sec/day` (`26,000 s/day` guard), `25 MB` max file (`24 MB` guard). `401/403` & `429` auto-cooldown. | Zero training on API payloads; enable ZDR toggle in GroqConsole Data Controls. |
| **Cloudflare Workers AI** (`cloudflare_workers_ai`) | **ACTIVE (SECONDARY / ZDR FAILOVER)** | Automatic Failover ASR + Primary ZDR Contextual MT | `@cf/openai/whisper-large-v3-turbo`, `@cf/meta/llama-4-scout-17b-16e-instruct`, fallback `@cf/openai/whisper`, `@cf/meta/m2m100-1.2b` | Live automatic failover verified (`HTTP 200` in `3.8–5.6 s`, `22` word stamps, exact Arabic & English `661 AH`, `~63.3 Neurons/min` end-to-end). | `10,000 Neurons/day` free (`9,200/day` hard guard, resets `00:00 UTC`). Zero paid fallback. | **Zero Data Retention (ZDR)**; audio discarded immediately, never trained on. |
| **Google Gemini Free** (`google_gemini_free_consented`) | **ACTIVE (STRICT OPT-IN ONLY)** | Consented Audio & Contextual MT Fallback | `gemini-3.5-transcribe`, `gemini-3.5-flash-lite` (fallback `gemini-2.5-flash-lite`) | • **Privacy Gate Test:** Blocked (`HTTP 503`) when consent is omitted.<br>• Consented `gemini-3.5-transcribe`: **`HTTP 200`**, `4.62 s` worker (`5.52 s` wall), `2` segs, exact punctuated Arabic.<br>• Consented `gemini-3.5-flash-lite` MT: **`HTTP 200`**, `8.65 s`, crisp English (`Noble Quran`). | Dynamic per-project Free Tier limits in Google AI Studio; `429` auto-cooldown. | **Consent disabled by default.** Google Free Tier may review/use data to improve products outside EEA/UK — never used silently for private user media. |
| **OpenRouter Free Models** (`openrouter_free_text`) | **ACTIVE (STRICT OPT-IN TEXT-ONLY)** | Consented Text-Only Contextual MT Fallback (NEVER Audio) | Strict `:free` allowlist only: `openrouter/free`, `nvidia/nemotron-3.5-lightning:free`, `google/gemma-4-26b-a4b-it:free` | • Account verified: `is_free_tier: true`, `limit: 50` daily free requests, `13` live `:free` models.<br>• **Consent Gate Test:** Blocked when consent is omitted.<br>• Consented MT (`openrouter/free` -> `liquid/lfm-3-1.7b:free`): **`HTTP 200`**, **`3.35 s`**, exact scholarly English (`Ibn Taymiyya`, `661 AH`, `Harran`). | `50 req/day` (`45/day` hard D1 guard, counting failed attempts too) & `20 req/min` (`18 RPM` guard). Paid models strictly blocked by `assertStrictlyFreeOpenRouterModel()`. | Text-only (never audio); opt-in consent required because free community endpoints may log prompts. |
| **Microsoft Azure AI Speech F0** (`azure_speech_f0`) | **UNAVAILABLE / STANDBY UNCONFIGURED** | Tertiary Monthly Recurring WAV/OGG ASR (`<=60 s`) | Adapter ready (`worker/src/providers/azureSpeech.ts`) with F0 `1`-concurrent-request lock & `16,500 s/mo` cap | Provided Speech credential did not match STS authentication across all 53 global Azure regions (`NO_STS_REGION_MATCHED` — key revoked, inactive, or bound to a custom subdomain). Not bound as a secret and not marked active. | F0 free tier: `5 hrs/mo` real-time STT, `1` concurrent request, no batch API. Never upgrade to S0. | Requires exact active F0 key + Azure Portal `Location/Region`. |
| **Microsoft Azure AI Foundry** (`azure_ai_foundry_payg`) | **DISABLED / EXCLUDED FROM PRODUCTION** | Experimental / Non-Free Only | Not activated | STS probe confirmed the separate Foundry key belongs to region `westus3` (`HTTP 200`), but **zero inference calls** were made because Azure AI Foundry serverless LLM/Whisper deployments are **Pay-As-You-Go** and require an explicit resource endpoint + deployment name + verified non-billed free credit. | No permanent recurring free tier for Foundry serverless model deployments. | Excluded from public production under strict `$0` / zero-PAYG-billing policy. |

---

## 2. Intelligent Routing Priority (Live in `worker/src/providers/router.ts`)

1. **Priority 0 — Optional Personal BYOK:** Tab-only `sessionStorage` user key (never stored/logged on server; zero shared quota consumed).
2. **Primary Free ASR:** **Groq** (`whisper-large-v3-turbo` default for speed + word timestamps; `whisper-large-v3` verified at 100% exact spelled-out Arabic; `26,000 s/day` guard, `<=24 MB`).
3. **Secondary / ZDR Failover ASR:** **Cloudflare Workers AI** (`@cf/openai/whisper-large-v3-turbo` -> `@cf/openai/whisper`; `9,200 Neurons/day` guard; `@cf/deepgram/nova-3` excluded for non-English).
4. **Tertiary Monthly Recurring ASR:** **Azure AI Speech F0** (activates automatically once valid `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` are added; `1` concurrent request lock; `<=60 s` WAV/OGG; `16,500 s/mo` guard).
5. **Contextual Subtitle Translation (1:1 Timestamp-Locked):**
   - Primary ZDR: **Cloudflare `@cf/meta/llama-4-scout-17b-16e-instruct`** (auto-offloads to **Groq `openai/gpt-oss-120b` / `qwen/qwen3.8-27b`** once Cloudflare daily Neurons exceed `80%`, or if Cloudflare cap is hit).
   - Strict Opt-In Consented Fallbacks (off by default): **Google `gemini-3.5-flash-lite`** -> **OpenRouter `:free` allowlist** (`openrouter/free` -> `nvidia/nemotron-3.5-lightning:free` -> `google/gemma-4-26b-a4b-it:free`).
6. **Zero Paid Fallback:** All free caps hard-stop with `HTTP 429` and `resets_at_utc`.

---

## 3. Security & Privacy Verification Checklist

- [x] **Zero API keys in source code, `.env`, `wrangler.toml`, `docs/`, frontend bundles, or Git history** (verified via automated secret scan).
- [x] **Zero secrets stored in Cloudflare D1 or KV** (D1 stores aggregate non-PII provider counters, job metadata, and 15-minute text cache only).
- [x] **Zero authorization headers logged or returned** (only safe `x-ratelimit-*` quota telemetry and sanitized status codes are returned).
- [x] **Zero paid services or Pay-As-You-Go deployments activated** (Foundry excluded; OpenRouter enforced `:free`-only; Cloudflare/Groq/Azure hard-capped below free limits).
- [x] **Security Rotation Note:** Because the credentials used for Groq, Gemini, and OpenRouter were previously pasted into chat history before activation, rotate any key at your convenience via `npx wrangler secret put <SECRET_NAME>` directly in your local terminal (zero code redeploy needed).
