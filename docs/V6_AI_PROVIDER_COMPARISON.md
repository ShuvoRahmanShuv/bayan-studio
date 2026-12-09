# Bayan Studio v6 — Multilingual Cloud & Local AI Provider Comparison

**Date:** 2026-12-09  
**Objective:** Compare legitimate free hosted AI providers and local desktop engines for Arabic (MSA + Egyptian, Gulf, Levantine), Urdu, Persian, Bengali, Turkish, and English speech-to-subtitle translation — strictly distinguishing permanent free quotas from temporary trial credits and disqualifying unsafe privacy defaults.

---

## 1. Master AI Provider Matrix

| Provider | Model(s) | Supported Tasks | Word Timestamps | Free Quota (Verified Official Docs) | Upload / Payload Cap | Data Retention & Model Training | Billing / Card? | V6 Role |
|---|---|---|---|---|---|---|---|---|
| **Groq Speech API** | `whisper-large-v3` | `/audio/transcriptions` **AND** `/audio/translations` (direct speech -> English) | **Yes** (`verbose_json` word + segment) | **20 RPM, 2,000 RPD, 7,200 audio sec/hr (~2 hrs/hr), 28,800 audio sec/day (~8 hrs/day)** (org-shared) | **25 MB** direct upload (free tier) | **No model training** contractually. Default 30-day reliability logs; **self-serve Zero Data Retention (ZDR)** toggle available in GroqConsole Data Controls | No card (`429` at limit) | **Primary ASR Candidate** (modular router ready; activates automatically when free `GROQ_API_KEY` secret is added) |
| **Groq Speech API (Turbo)** | `whisper-large-v3-turbo` | `/audio/transcriptions` **ONLY** (**NO** `/audio/translations`!) | **Yes** (`verbose_json` word + segment) | Same org-shared audio quota (20 RPM, 2,000 RPD, 7,200 ASH, 28,800 ASD) | **25 MB** direct upload (free tier) | Same Groq ZDR / no-training policy | No card (`429` at limit) | **Primary Fast ASR** (paired with contextual text translation for bilingual subtitles) |
| **Cloudflare Workers AI** | `@cf/openai/whisper-large-v3-turbo`, `@cf/openai/whisper`, `@cf/meta/llama-4-scout-17b-16e-instruct`, `@cf/meta/m2m100-1.2b` | ASR (`transcribe`) + separate contextual JSON batch translation | **Yes** (`words[]` + `segments[]` verified live on 9/9 languages) | **10,000 Free Neurons/day** (~`46.63` Neurons/audio min on `whisper-large-v3-turbo` => ~**150–214 audio min/day** including translation) | Worker isolate `128 MB` RAM -> enforce **`<= 4 MB` / `<= 95 s`** audio chunks | **Zero Data Retention (ZDR)**; audio & text are **never** used to train models | **No card** (hard-stops on Free plan) | **LIVE ACTIVE DEFAULT** (verified live on all 9 languages out-of-the-box at `$0`) |
| **Google Gemini API (Free Tier)** | `gemini-2.5-flash` / `gemini-2.5-flash-lite` | Multimodal audio + contextual structured JSON text translation | Approximate / prompt-estimated (not forced-aligned) | Free per-project RPM/TPM/RPD quotas (reset midnight PT) | 20 MB inline / Files API | **PRIVACY WARNING:** Free-tier inputs & outputs **may be reviewed by humans and used by Google to improve/train products** (outside EEA/UK) | No card | **STRICTLY OPT-IN TEXT TRANSLATION ONLY** (disabled by default; requires `GEMINI_API_KEY` AND explicit user `allow_gemini_free_tier_training_consent: true`) |
| **Hugging Face Inference Providers** | Routes to partner providers | Varies | Varies | **No recurring free tier for Inference Providers** (`HTTP 402` on Free accounts; `$2/mo` credits require paid PRO `$9/mo`) | Varies | Partner-dependent | Paid PRO required | **REJECTED** (not free for public API routing) |
| **AssemblyAI** | Universal-2 / Slam-1 | ASR + separate translation | Yes | **$50 one-time signup credit** (not a renewing free tier) | Direct upload | Does not train | Expires when credit runs out | **REJECTED** (temporary trial credit, not sustainable free tier) |
| **Deepgram** | Nova-3 | ASR only (needs separate MT) | Yes | **$200 one-time signup credit** (not a renewing free tier) | Direct upload | Does not train | Expires when credit runs out | **REJECTED** (non-renewing credit) |
| **Local Desktop Engine (CTranslate2 / ONNX)** | `faster-whisper` (`small`/`medium`/`large-v3`) + `nllb-200` / `opus-mt` | 100% offline local ASR + MT | Yes (`faster-whisper`) | **Unlimited** (runs on user's desktop CPU/GPU) | Device disk/RAM | **100% Private On-Device** | `$0` | **Desktop Offline Fallback** (kept for `>= 8 GB` Windows/desktop users; disabled by default on `3–6 GB` phones) |

---

## 2. Critical Technical Distinctions Verified From Official Docs

1. **`whisper-large-v3` vs `whisper-large-v3-turbo` on Groq:**
   - Do **not** route `/audio/translations` to `whisper-large-v3-turbo` — Groq's official docs explicitly specify `whisper-large-v3-turbo` supports **transcription only**, while `whisper-large-v3` supports both transcription and direct English translation.
   - Furthermore, for Bayan Studio's core bilingual product (Original Arabic/Urdu/Bengali captions + English translated captions + editable dual tracks), **Stage 1 ASR (`transcribe`) + Stage 2 Contextual Text Translation** is strictly superior to direct audio-to-English translation because it preserves the original-script transcript AND lets users switch target languages (`en`, `ar`, `ur`, `bn`, `tr`, `fr`, `es`, `id`, `de`, `hi`) without re-transcribing audio!
   - When a user only wants English output and contextual MT is throttled, our V6 router can use Groq `whisper-large-v3` direct `/audio/translations` as an explicit fallback capability!

2. **Cloudflare Workers AI Free Budget Math (`10,000` Neurons/day):**
   - `@cf/openai/whisper-large-v3-turbo`: ~`46.63` Neurons per audio minute.
   - Contextual batch translation via `@cf/meta/llama-4-scout-17b-16e-instruct`: ~`10–25` Neurons per 60-second subtitle chunk (depending on token length).
   - Combined cost per 1 minute of transcribed + translated video: ~**`57–72` Neurons/minute**.
   - Realistic daily free throughput within our protective **`9,200` Neuron hard ceiling**: ~**125–160 audio minutes/day** (e.g., ~25–35 five-minute videos/day across all public users), resetting daily at **00:00 UTC**.
   - When Groq's free tier (`28,800` audio seconds/day = **480 audio minutes/day**) is also configured via `GROQ_API_KEY`, combined free public throughput scales to **~600+ audio minutes/day** at `$0/month`!

3. **Why Gemini Free Tier Is Gated Behind Explicit Consent:**
   - Google's official Gemini API Terms confirm that Free Tier content may be used to train models and reviewed by humans (outside EEA/UK).
   - Bayan Studio v6 therefore **never** sends user audio to Gemini Free Tier, **never** enables Gemini Free by default, and only permits Gemini Free for **text-only contextual subtitle translation** if both `GEMINI_API_KEY` is configured server-side AND the user explicitly opts in via a visible training-data consent switch.
