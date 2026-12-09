# Bayan Studio v6.2 — Final Security, Privacy & Zero-Cost Audit Report

**Audit Date:** 2026-12-09  
**Live Production API:** `https://bayan-studio-api.bayan-studio.workers.dev` (`API_VERSION = "6.2.0"`)  
**Live Production Frontend:** `https://bayan-studio.pages.dev/` & `/studio/`

---

## 1. Credential & Secret Handling Audit

| Security Boundary | Verified Implementation | Verification Result |
|---|---|---|
| **Server-Side API Secrets** | Stored exclusively in Cloudflare Workers Encrypted Secrets vault (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`). Bound via raw stdin without trailing CRLF. | **PASS** — `npx wrangler secret list` returns names only (`GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY`). |
| **Source Code, Docs & Git History** | Automated regex scan across `worker/src/`, `worker/wrangler.toml`, `docs/`, `frontend/src/`, and `frontend/dist/`. | **PASS** — `0` real API keys, `0` GitHub tokens, `0` Cloudflare tokens, `0` Android keystore credentials. |
| **Frontend JS Bundles** | `frontend/dist/` inspected; zero provider keys embedded. Optional BYOK keys remain strictly inside browser `window.sessionStorage` (cleared on tab close). | **PASS** — `0` secrets in client bundles. |
| **Database & KV Storage** | Cloudflare D1 (`bayan-studio-db`) stores only aggregate non-PII provider counters, job records, and 15-minute text chunk cache (`chunk_cache`). BYOK requests bypass shared cache and are never logged or stored. | **PASS** — `0` credentials or user video files persisted in D1 or KV. |
| **Request / Response Logging** | Authorization and `X-Bayan-BYOK-*` headers are never logged or echoed. Live invalid-BYOK probe returned `HTTP 401` (`BYOK_AUTH_FAILED`) with `KEY_ECHOED=False`. | **PASS** |
| **Android Release Keystore** | Existing keystore (`bayan-release.jks`) preserved untouched outside repository; credentials read strictly into transient process memory during Gradle signing and cleared in `finally`. | **PASS** — `apksigner verify` confirms identical signer SHA-256 across `v6.0.0`, `v6.1.0`, and `v6.2.0`. |

### Advisory: Post-Chat Key Rotation
The currently active `GROQ_API_KEY`, `GEMINI_API_KEY`, and `OPENROUTER_API_KEY` values were originally pasted into chat history before being bound directly into Cloudflare Worker Secrets per your explicit instruction. Because chat transcripts are not a secret vault, you can rotate any key at any time directly from your local PowerShell terminal with **zero code changes or redeploys**:

```powershell
Set-Location "c:\Shuv\Antigravity\Video editing\projects\captions-ai-translator\worker"
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put OPENROUTER_API_KEY
```

---

## 2. Privacy Boundary Verification (Local Video vs. Cloud Audio)

All previously identified Studio and homepage copy contradictions have been resolved and verified live on `https://bayan-studio.pages.dev/`:
- **Local On-Device Processing (0 Bytes Video Uploaded):** Original video files, video preview/decoding, timeline editing, and final burned-in MP4 rendering (Android Media3 / WebCodecs H.264 / Desktop FFmpeg QSV) stay 100% local on the user's device. Cloudflare R2 remains intentionally disabled.
- **Default Cloud AI Mode (Zero Data Retention):** With explicit user consent (`Cloud AI Audio Consent`), only compact extracted mono audio chunks (`<=60 s`) are transmitted over HTTPS to Zero-Data-Retention / non-training providers (**Groq** primary + **Cloudflare Workers AI** automatic failover).
- **Strict Opt-In Privacy Gate for Training-Eligible Free Tiers:**
  - **Google Gemini Free Tier** (`google_gemini_free_consented`) is **disabled by default** (`allowGeminiFreeTierConsent === false`). Live probe confirmed requests without explicit consent are blocked (`HTTP 503` without invoking Gemini).
  - **OpenRouter Free Models** (`openrouter_free_text`) is **disabled by default** and strictly **text-only** (never receives audio). Live probe confirmed requests without explicit consent are blocked.
- **Optional Desktop Local Mode (`>=8 GB RAM` PCs):** Runs Whisper and NLLB-200 100% offline with Strict Offline Lock.

---

## 3. Zero-Cost & Zero-Paid-Fallback Verification

| Control | Enforced Guardrail | Verified Result |
|---|---|---|
| **Cloudflare Daily Free Budget** | `DAILY_NEURON_BUDGET = 9200` (below `10,000` free cap) | **PASS** — Bundled `v6.2.0` test returned `HTTP 429 QUOTA_EXHAUSTED`, `resets_at_utc`, **`0` `AI.run` calls, `0` outbound `fetch` calls**. |
| **All 5 Providers Exhausted + Consent=False** | Groq `26,000 s/day`, CF `9,200 N/day`, Azure `16,500 s/mo`, OpenRouter `45 RPD` | **PASS** — Returned `HTTP 429`, **`0` unconsented Gemini calls, `0` paid fallbacks**. |
| **Per-Session Daily Fairness** | `MAX_SESSION_CHUNKS_PER_DAY = 40` | **PASS** — Returned `HTTP 429 SESSION_QUOTA_EXHAUSTED` with `0` AI calls. |
| **Per-Job Duration Cap** | `MAX_JOB_DURATION_SEC = 660` (`11 min`) | **PASS** — Returned `HTTP 400 JOB_DURATION_EXCEEDED` with `0` AI calls. |
| **OpenRouter Free-Only Allowlist** | `assertStrictlyFreeOpenRouterModel()` requires `openrouter/free` or `:free` suffix | **PASS** — Paid models throw `OPENROUTER_PAID_MODEL_BLOCKED` before `fetch()`. |
| **Azure AI Foundry PAYG** | Excluded from production router; zero inference calls | **PASS** — `$0.00` incurred. |
