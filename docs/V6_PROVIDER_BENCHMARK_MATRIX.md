# Bayan Studio v6.1 — Identical-Fixture Multi-Provider Benchmark Matrix

**Benchmark Date:** 2026-12-09  
**Test Harness:** `backend/tests/benchmark_v6_providers.py` (reusable automated multi-provider benchmark runner)  
**Input Dataset:** Identical 9-language verified speech fixtures (`backend/tests/fixtures_generated/`: Arabic MSA, Egyptian Arabic, Gulf Arabic, Levantine Arabic, Urdu, Persian/Farsi, Bengali, Turkish, English) evaluated under identical scoring (`compute_wer_cer`, native-script ratio, word-timestamp presence, wall-clock latency, and actual Neuron usage).  
**Honesty Rule:** Only providers with live authorized access in this environment have measured numbers below. Providers whose API keys are not yet configured are explicitly marked **`Pending Free API Key`** — zero numbers were fabricated or extrapolated.

---

## 1. Master 9-Language ASR Accuracy & Speed Matrix (Identical Fixtures)

| Language / Dialect | Local CPU `faster-whisper large-v3-turbo` (`int8`, i5-8265U) | Cloudflare `@cf/openai/whisper-large-v3-turbo` (`46.64 N/min`) | Cloudflare `@cf/openai/whisper` (Legacy Fallback) | Cloudflare `@cf/deepgram/nova-3` (`472.73 N/min`) | Groq / Azure F0 / Gemini 3.5 / Direct Deepgram / AssemblyAI |
|---|---|---|---|---|---|
| **Arabic MSA** | WER `16.7%` / CER `15.8%` *(digits `661` vs words)* · `69.31 s` total | **WER `16.7%` / CER `15.8%`** · `3.04 s` ASR · `words[]` Yes | WER `33.3%` / CER `9.9%` · `3.23 s` · `words[]` Yes | **FAILED (`120.8%` WER / `158.4%` CER)** · rejected `ar`, Latinized under `multi` (`1.30 s`) | *Harness ready; pending free API key* |
| **Egyptian Arabic (`ar-eg`)** | WER `23.5%` / CER `6.7%` · `~35 s` | **WER `23.5%` / CER `6.7%`** · `1.91 s` ASR · `words[]` Yes | WER `52.9%` / CER `13.3%` · `2.70 s` · `words[]` Yes | **FAILED (`100.0%` WER)** · returned empty string `""` (`0.38 s`) | *Harness ready; pending free API key* |
| **Gulf Arabic (`ar-sa`)** | WER `6.2%` / CER `1.5%` · `~32 s` | **WER `6.2%` / CER `1.5%`** · `2.30 s` ASR · `words[]` Yes | WER `37.5%` / CER `8.7%` · `2.41 s` · `words[]` Yes | **FAILED (`131.2%` WER / `163.8%` CER)** · Latinized under `multi` (`0.80 s`) | *Harness ready; pending free API key* |
| **Levantine Arabic (`ar-lb`)** | WER `62.5%` / CER `18.1%` · `29.05 s` | **WER `56.2%` / CER `18.1%`** · `4.93 s` ASR · `words[]` Yes | WER `56.2%` / CER `15.3%` · `2.10 s` · `words[]` Yes | **FAILED (`112.5%` WER / `111.1%` CER)** · garbled French/Latin (`0.70 s`) | *Harness ready; pending free API key* |
| **Urdu (`ur`)** | WER `7.1%` / CER `2.0%` · `27.84 s` | **WER `7.1%` / CER `2.0%`** · `1.45 s` ASR · `words[]` Yes (Nastaliq) | WER `35.7%` / CER `10.0%` · `1.91 s` · `words[]` Yes | **FAILED (`185.7%` WER / `100.0%` CER)** · output Hindi Devanagari (`0.71 s`) | *Harness ready; pending free API key* |
| **Persian / Farsi (`fa`)** | WER `8.3%` / CER `2.2%` · `~29 s` | **WER `0.0%` / CER `0.0%`** · `3.15 s` ASR · `words[]` Yes | WER `75.0%` / CER `17.4%` · `1.74 s` · `words[]` Yes | **FAILED (`258.3%` WER / `100.0%` CER)** · output Devanagari (`0.78 s`) | *Harness ready; pending free API key* |
| **Bengali (`bn`)** | WER `63.6%` / CER `19.3%` · `33.94 s` (`100%` Bengali script) | WER `81.8%` / CER `22.8%` · `1.65 s` ASR · **`100.0%` Bengali script** (`0` Devanagari) | **FAILED (`118.2%` WER / `100%` CER)** · **`0.0%` Bengali script** (emitted Urdu/Arabic script!) | **FAILED (`245.4%` WER / `100%` CER)** · **`0.0%` Bengali script** (`55` Devanagari chars!) | *Harness ready; pending free API key* |
| **Turkish (`tr`)** | WER `0.0%` / CER `0.0%` · `~24 s` | **WER `0.0%` / CER `0.0%`** · `2.00 s` ASR · `words[]` Yes | WER `14.3%` / CER `1.4%` · `1.51 s` · `words[]` Yes | **FAILED (`121.4%` WER / `56.2%` CER)** · garbled multilingual mix (`0.67 s`) | *Harness ready; pending free API key* |
| **English (`en`)** | WER `12.5%` / CER `11.4%` · `~22 s` | **WER `12.5%` / CER `11.4%`** · `1.59 s` ASR · `words[]` Yes | WER `18.8%` / CER `13.2%` · `1.39 s` · `words[]` Yes | **PASS (`12.5%` WER / `7.9%` CER)** · `0.92 s` · `16` word stamps | *Harness ready; pending free API key* |

---

## 2. Critical Empirical Discoveries From Live Testing

### Discovery 1 — Cloudflare-Hosted `@cf/deepgram/nova-3` Must NEVER Be Used for Arabic, Urdu, Persian, Bengali, or Turkish
Testing Cloudflare's `@cf/deepgram/nova-3` on all 9 fixtures exposed a severe platform limitation that marketing docs do not highlight:
- Explicit `language="ar"`, `"ur"`, `"fa"`, `"bn"`, and `"tr"` all returned **HTTP 400**.
- Falling back to `language="multi"` produced unusable cross-script hallucinations across **8 out of 8 non-English languages**:
  - **Arabic MSA:** `"Walid al Imam o Ibnutti niyattafi madina tihorram..."` (`120.8%` WER)
  - **Egyptian Arabic:** `""` (empty output, `100.0%` WER)
  - **Bengali:** `"आज अमरा इतिहास ओ गैन और जुनैर गुरु तो शंपुर के शौक्षे पर आलोचना कोरबो."` (`55` Devanagari chars, `0` Bengali chars — `0.0%` native script!)
  - **Urdu & Persian:** Transliterated into Hindi Devanagari (`185.7%` and `258.3%` WER).
- It succeeded **only on English** (`12.5%` WER in `0.92 s`), yet costs **`472.73 Neurons/min`** — **10.1× more expensive** than `@cf/openai/whisper-large-v3-turbo` (`46.64 Neurons/min`).
- **Architectural Enforcement:** `worker/src/providers/cloudflareAi.ts` and `router.ts` explicitly ban routing non-English speech to `@cf/deepgram/nova-3`.

### Discovery 2 — `@cf/openai/whisper-large-v3-turbo` Does NOT Perform Direct Arabic-to-English Translation
Passing `{"task": "translate", "language": "ar"}` to `@cf/openai/whisper-large-v3-turbo` on our Arabic MSA fixture completed in `2.39 s`, but returned **untranslated Arabic**:
> `"ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم"`

This empirically confirms OpenAI's architectural note (Whisper Large v3 Turbo prunes decoder layers from 32 to 4 for speed, sacrificing direct speech-to-English translation). Therefore, **both** Cloudflare and Groq Turbo routes MUST run **`task="transcribe"` + separate contextual LLM translation**, never direct Turbo translation. (Only full 32-layer `whisper-large-v3` on Groq supports `/audio/translations`, and even there, transcription + LLM translation preserves bilingual captions, glossary terms, and exact word-level timestamps.)

### Discovery 3 — Legacy `@cf/openai/whisper` Breaks Bengali Script Completely
Legacy `@cf/openai/whisper` emitted **Arabic/Urdu script** for Bengali (`"آج امرائی تیحس اوگان..."`, `0.0%` Bengali native script, `118.2%` WER) and degraded Arabic/Urdu/Persian WER by **2× to 6×** relative to `whisper-large-v3-turbo`. It is retained strictly as an emergency fallback if Turbo throws a transient `5xx`.

---

## 3. Translation Engine Quality Comparison (Identical Transcripts)

| Translation Engine | Live Measured / Status | Arabic MSA Scholarly Fidelity | Gulf / Egyptian Dialect Quality | Bengali -> English Fidelity | Failure Rate |
|---|---|---|---|---|---:|
| **Cloudflare `@cf/meta/llama-4-scout-17b-16e-instruct`** | **Measured Live** (`0.68–1.56 s` / chunk) | **Best** (*"Imam Ibn Taymiyyah was born in the city of Harran in 661 AH..."* — preserves Hijri `AH` & glossary) | **Best** (natural conversational English; understands *شلونك* and Egyptian cadence) | **Best** (recovered exact meaning despite phonetic ASR spelling) | `0.0%` |
| **Local `nllb-200-600m-int8`** | **Measured Live** (`2.6–6.8 s` CPU) | Fair (*"son of Timiyah... 661 AD"* without glossary post-fix) | Moderate (literal idiom artifacts) | Weak (*"Amra's history"*) | `0.0%` |
| **Cloudflare `@cf/meta/m2m100-1.2b`** | **Measured Live** (`0.5–1.1 s`) | Fair (literal, loses scholarly nuance) | **Weak** (hallucinated *"Ladies and gentlemen"* on Egyptian & *"Shannon"* on Gulf *شلونك*) | Moderate | `0.0%` |
| **Groq `llama-3.3-70b-versatile` / Gemini `gemini-3.5-flash-lite` / OpenRouter `nemotron-3-nano:free`** | *Adapters & benchmark harness ready; pending free API keys* | Pending live key | Pending live key | Pending live key | N/A |

---

## 4. Reproducing / Extending the Live Benchmark With New Free Keys

Once any optional free API key is exported in your local shell, run the identical 9-language benchmark harness without modifying code:

```powershell
# PowerShell (from projects/captions-ai-translator/backend)
$env:GROQ_API_KEY = "..."              # optional
$env:AZURE_SPEECH_KEY = "..."          # optional (F0 SKU)
$env:AZURE_SPEECH_REGION = "eastus"    # optional
$env:GEMINI_API_KEY = "..."            # optional (non-sensitive fixtures only)
$env:OPENROUTER_API_KEY = "..."        # optional (text translation)
$env:DEEPGRAM_API_KEY = "..."          # optional ($200 trial benchmark)
$env:ASSEMBLYAI_API_KEY = "..."        # optional ($50 trial benchmark)
.\.venv\Scripts\python.exe tests\benchmark_v6_providers.py --out benchmark_results.json
```
