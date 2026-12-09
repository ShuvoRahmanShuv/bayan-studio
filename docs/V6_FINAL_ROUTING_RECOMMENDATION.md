# Bayan Studio v6.1 — Final Evidence-Based Routing Architecture Recommendation

**Decision Date:** 2026-12-09  
**Decision Basis:** Weighted evaluation across all 8 engineering criteria — **Arabic & dialect accuracy**, **contextual English translation quality**, **word-level timestamps**, **speed**, **recurring free quota**, **public-app ToS compliance**, **user privacy (Zero Data Retention)**, and **mobile reliability** — grounded in our live 9-language benchmark (`docs/V6_PROVIDER_BENCHMARK_MATRIX.md`).

---

## 1. Recommended Production Routing Stack (Implemented Live in Worker `v6.1.0`)

```
[Client: Mobile Web / PWA / Android APK / Desktop]
  (0 bytes video uploaded · <=60 s mono audio chunks · optional sessionStorage BYOK headers)
                         │
                         ▼
   [Cloudflare Worker v6.1.0 — Modular AI Router + D1 Quota/Cache]
                         │
   ┌─────────────────────┴──────────────────────────────────────────────┐
   │ PRIORITY 0 — OPTIONAL PERSONAL BYOK (Explicit Opt-In, Tab-Only)    │
   │   • User Groq Key -> User Azure F0 Key (WAV <=60s)                 │
   │   • User Gemini Key (consent required) -> User OpenRouter (MT)     │
   │   • Zero server storage/logging; zero shared-quota consumption     │
   └─────────────────────┬──────────────────────────────────────────────┘
                         ▼ (Normal users: zero API keys needed)
   ┌────────────────────────────────────────────────────────────────────┐
   │ SPEECH RECOGNITION (ASR) ROUTING CHAIN                             │
   │ 1. PRIMARY (when GROQ_API_KEY configured):                         │
   │    Groq `whisper-large-v3-turbo` (26,000 s/day guard, <=24 MB,     │
   │    word timestamps, ZDR toggle, fastest hosted Whisper)            │
   │ 2. ACTIVE DEFAULT / AUTOMATIC FAILOVER (LIVE TODAY):               │
   │    Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo`       │
   │    (ZDR, 9,200 N/day guard, proven best Arabic/Urdu/Persian/       │
   │    Bengali native script + word timestamps)                        │
   │    -> emergency fallback: `@cf/openai/whisper`                     │
   │    (NEVER routes non-English to `@cf/deepgram/nova-3`)             │
   │ 3. TERTIARY MONTHLY RECURRING OVERFLOW (when AZURE_SPEECH_KEY set):│
   │    Microsoft Azure AI Speech F0 real-time REST (`<=60 s` WAV/OGG,  │
   │    `format=detailed` word timestamps, 4.58 hrs/mo hard guard)      │
   │ 4. OPTIONAL CONSENTED FALLBACK (OFF BY DEFAULT):                   │
   │    Google `gemini-3.5-transcribe` ONLY if `GEMINI_API_KEY` set AND │
   │    user explicitly ticks Google Free Tier training-data consent    │
   └─────────────────────┬──────────────────────────────────────────────┘
                         ▼ (1:1 Timestamp-Locked Subtitle Cues)
   ┌────────────────────────────────────────────────────────────────────┐
   │ CONTEXTUAL SUBTITLE TRANSLATION ROUTING CHAIN                      │
   │ 1. PRIMARY ZDR (LIVE TODAY):                                       │
   │    Cloudflare `@cf/meta/llama-4-scout-17b-16e-instruct`            │
   │    (dialect-aware + glossary + Hijri AH faithful; auto-offloads to │
   │    Groq `llama-3.3-70b-versatile` once CF exceeds 80% daily cap)   │
   │    -> emergency ZDR fallback: `@cf/meta/m2m100-1.2b`               │
   │ 2. OPTIONAL CONSENTED TEXT FALLBACKS (OFF BY DEFAULT):             │
   │    Google `gemini-3.5-flash-lite` -> OpenRouter Free               │
   │    (`nvidia/nemotron-3-nano-30b-a3b:free` -> `openrouter/free`,    │
   │    guarded at 45 RPD / 18 RPM; text-only, NEVER audio)             │
   └────────────────────────────────────────────────────────────────────┘
```

---

## 2. Why This Architecture Beats Every Single-Provider Alternative

1. **Best Measured Arabic, Urdu, Persian & Bengali Script Quality:**
   - Live identical-fixture testing proved `@cf/openai/whisper-large-v3-turbo` delivers `0.0%` Persian WER, `0.0%` Turkish WER, `6.2%` Gulf Arabic WER, `7.1%` Urdu WER (zero Hindi drift), `16.7%` MSA Arabic WER, and **`100.0%` Bengali native script** (`0` Devanagari) — outperforming Cloudflare's legacy Whisper by `2×–6×` and completely crushing Cloudflare's `@cf/deepgram/nova-3` (which failed all 8 non-English languages).
   - Pairing Turbo transcription with contextual LLM translation (`llama-4-scout-17b` / `llama-3.3-70b`) beat both direct Turbo translation (which failed to translate Arabic into English!) and classical NMT (`m2m100-1.2b` / `nllb-200`), properly preserving Islamic terminology (*Ibn Taymiyyah*, *661 AH*) and Gulf/Egyptian idioms.
2. **True Zero-Cost Sustainability (`$0.00/mo`) Without Fake "Free" Traps:**
   - Relies exclusively on **Category A recurring free allocations** (Cloudflare Workers AI + optional Groq + optional Azure F0) plus **Category E local desktop OSS** and **Optional BYOK**.
   - Explicitly rejects Category B one-time trials (Deepgram `$200`, AssemblyAI `$50`) as production backbones and excludes DeepL API Free (retired), HF ZeroGPU (5 min/day), and NVIDIA NIM (non-production license).
3. **Uncompromising User Privacy:**
   - Default traffic hits **Zero Data Retention** providers only; original videos never leave the user's phone or PC (`0 bytes` video uploaded; R2 disabled).
   - Providers whose free tiers may log or train on payloads (**Google Gemini Free Tier**, **OpenRouter `:free`**) are hard-gated behind explicit, unchecked-by-default user consent flags.
   - Optional BYOK keys live solely in browser `sessionStorage` and Worker request memory — never saved to D1/KV or logged.
4. **Zero-Rebuild Activation Path for Additional Free Capacity:**
   - Bayan Studio works publicly **today** on Cloudflare Workers AI (`~145` translated audio min/day).
   - Whenever you want to **quadruple** shared recurring free capacity (`~578` translated audio min/day) with zero code changes or redeploys, simply add your single legitimate free Groq key as a Worker secret:
     ```powershell
     # PowerShell (inside projects/captions-ai-translator/worker)
     npx wrangler secret put GROQ_API_KEY
     # Optional tertiary monthly recurring overflow (Azure F0 SKU only):
     npx wrangler secret put AZURE_SPEECH_KEY
     npx wrangler secret put AZURE_SPEECH_REGION
     # Optional strictly opt-in consented fallbacks:
     npx wrangler secret put GEMINI_API_KEY
     npx wrangler secret put OPENROUTER_API_KEY
     ```
   - Never rotate multiple personal accounts to evade rate limits; one legitimate free account per provider stays cleanly within provider terms, and heavy users can supply their own personal key in **Settings -> Optional: Personal API Keys**.
