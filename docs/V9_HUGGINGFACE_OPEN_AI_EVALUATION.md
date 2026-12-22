# Bayan Studio V9.0.0 — Hugging Face & Sustainable Open-Source AI Evaluation

**Evaluated For Hardware:** HP EliteBook 840 G6 — Intel Core i5-8265U (4C/8T), Intel UHD Graphics 620, 16 GB RAM, Windows 11  
**Purpose:** Identify genuinely sustainable, commercially clear open-source and free/low-cost AI models that continue working reliably after promotional Azure credits expire (`January 8, 2027`).

---

## 1. Critical Distinction: Weights vs. Hosted Inference

Never confuse **free downloadable model weights** with **free hosted cloud inference**:

| Execution Category | Cost | Practical Reality in 2026 |
|---|---|---|
| **1. Free Downloadable Open Weights (Local CPU / Browser ONNX / CTranslate2 / GGUF)** | `$0` forever (runs locally on your i5-8265U + 16 GB RAM) | 100% sustainable, zero recurring API bills, complete privacy, offline-capable; bounded strictly by CPU speed and 16 GB system RAM. |
| **2. Free Hosted Inference (Cloudflare Workers AI, Groq Free, HF Free Inference Credits, ZeroGPU Spaces)** | `$0` within strict daily/monthly quotas | Cloudflare Workers AI (`10,000 Neurons/day`, ZDR) and Groq Free (`28,800 audio sec/day`) remain production-viable; Hugging Face Serverless Inference Free tier is strictly limited to tiny monthly developer credits (`~$0.10/mo`) and returns `402 Payment Required` / `429` for sustained app traffic; Hugging Face **ZeroGPU Spaces** require a paid Pro subscription (`$9/mo`) for priority/commercial apps and are strictly interactive/non-production. |
| **3. Paid Hosted Inference (HF Inference Endpoints, Azure S0 post-trial, DeepSeek/MiniMax PAYG)** | Metered per token / per hour | Reliable for scaled SaaS once revenue exists, but excluded from Bayan Studio's `$0` free operating floor. |

---

## 2. Candidate Evaluation Matrix (Realistic for i5-8265U / 16 GB RAM)

Models requiring `>12 GB` RAM or dedicated NVIDIA CUDA GPUs (`70B+`, unquantized `14B–32B`, full-precision `2B` encoder-decoder stacks without quantization) are explicitly excluded as impractical on this laptop.

### A. Arabic Speech Recognition (ASR) & Whisper Alternatives

| Hugging Face Repository | Architecture & Size | License & Commercial Use | Practical RAM (INT8 / Q4-Q5 CPU) | i5-8265U CPU Viability | Notes for Bayan Studio |
|---|---|---|---|---|---|
| `Systran/faster-whisper-small` (`openai/whisper-small`) | 244M CTranslate2 INT8 (`~240 MB` disk) | **MIT** — Commercial OK | `~0.9–1.2 GB` RAM | **Fast (`~1.5×–2.2×` RT)** | Already bundled as local fallback; decent MSA, misses specialized Fiqh/dialect terms without initial prompt. |
| `Systran/faster-whisper-medium` (`openai/whisper-medium`) | 769M CTranslate2 INT8 (`~760 MB` disk) | **MIT** — Commercial OK | `~1.8–2.4 GB` RAM | **Usable (`~0.5×–0.8×` RT)** | Strong MSA + dialect upgrade over `small` for offline desktop users. |
| `mobiuslabsgmbh/faster-whisper-large-v3-turbo` / `ggufvault/whisper-large-v3-turbo-GGUF` (`Q5_K_M`) | 809M (4-layer decoder) (`~550–800 MB`) | **MIT** — Commercial OK | `~1.8–2.6 GB` RAM | **Best Offline Balance (`~0.8×–1.4×` RT)** | **Top recommended local desktop ASR upgrade**: near `large-v3` Arabic accuracy at `~4×` faster CPU speed than full `large-v3`. |
| `oddadmix/whisper-large-v3-turbo-arabic-dialectal-v2` | 809M Whisper Turbo Arabic fine-tune | **MIT / Apache-2.0** (verify repo card) | `~1.8–2.6 GB` RAM (when CTranslate2 INT8 / GGUF converted) | **Strong Arabic Dialect Candidate** | Purpose-fine-tuned on Egyptian, Gulf, Levantine, Moroccan, and MSA Arabic; high value for future local CTranslate2 conversion. |
| `CohereLabs/cohere-transcribe-arabic-07-2026` | 2B dedicated Arabic ASR | **Apache-2.0** — Commercial OK | `~4.5–6.0 GB` (FP16) / `~2.2 GB` (INT8 if exported) | **Heavy on CPU (better on Cloud / GPU)** | Leads open Arabic multi-dialect/code-switch benchmarks, but slow on 4-core i5-8265U CPU without quantized ONNX/CTranslate2 runtime. |
| `onnx-community/whisper-base` & `onnx-community/whisper-small` | WebGPU / WASM ONNX (`q4/q8`, `~150–380 MB`) | **MIT / Apache-2.0** | `~450–900 MB` browser RAM | **Works in Browser / Desktop Offline** | Already integrated in Bayan Studio `aiWorker.ts` for offline browser mode. |

### B. Word-Level Forced Alignment & CTC Models

| Hugging Face Repository | Architecture & Size | License & Commercial Use | Practical RAM (CPU) | i5-8265U CPU Viability | Role in Bayan Studio |
|---|---|---|---|---|---|
| `facebook/mms-1b-all` (or `mms-300m` Arabic CTC adapter) | 300M–1B CTC acoustic model | **CC-BY-NC-4.0** (**Non-Commercial ONLY**) | `~1.2–2.2 GB` RAM | **Fast CTC Alignment** | **Warning:** CC-BY-NC-4.0 prohibits commercial SaaS bundling; usable strictly for personal research/benchmarking. |
| `jonatasgrosman/wav2vec2-large-xlsr-53-arabic` | 315M Wav2Vec2 CTC (`~320 MB` INT8) | **Apache-2.0** — Commercial OK | `~1.0–1.5 GB` RAM | **Fast (`>4×` RT on CPU)** | Commercially safe CTC forced-alignment candidate for refining Arabic word boundaries offline. |
| `snakers4/silero-vad` (ONNX `v5`) | `<2 MB` ONNX neural VAD | **MIT** — Commercial OK | `<50 MB` RAM | **Ultra-fast (`>100×` RT)** | Gold-standard lightweight VAD for speech-region vs. silence separation on desktop/Python; paired with our zero-dependency JS RMS/ZCR VAD in browser/mobile. |

### C. Translation & Lightweight Multilingual LLMs (Arabic → English, Arabic → Bangla, English → Bangla)

| Hugging Face Repository | Architecture & Size | License & Commercial Use | Practical RAM (CPU) | i5-8265U CPU Viability | Quality & Recommendation |
|---|---|---|---|---|---|
| `Helsinki-NLP/opus-mt-ar-en` | ~77M Seq2Seq (`~300 MB` / `~90 MB` q8) | **Apache-2.0 / CC-BY-4.0** — Commercial OK | `~350 MB` RAM | **Very Fast (`>10×` RT)** | Best lightweight offline Arabic→English fallback, though lacks deep Fiqh/idiomatic context. |
| `facebook/nllb-200-distilled-600M` (CTranslate2 INT8) | 600M (`~620 MB` INT8) | **CC-BY-NC-4.0** (**Non-Commercial ONLY**) | `~1.4 GB` RAM | **Fast (`~4×–6×` RT)** | Already disclosed in `THIRD_PARTY_NOTICES.md` as optional non-commercial local fallback; weak on Classical Arabic Fiqh nuances (`السنة` -> "year"). |
| `google/madlad400-3b-mt` | 3B MT (`~1.8 GB` INT8) | **Apache-2.0** — Commercial OK | `~3.2–4.0 GB` RAM | **Moderate (`~1.5×–2×` RT)** | Commercially clean 400+ language MT supporting `ar→en`, `ar→bn`, `en→bn`, heavier than NLLB-600M. |
| `Qwen/Qwen2.5-3B-Instruct-GGUF` (`Q4_K_M`, `~1.9 GB`) & `Qwen/Qwen3-4B-GGUF` (`Q4_K_M`, `~2.5 GB`) | 3B–4B GGUF LLM via `llama.cpp` | **Apache-2.0** — Commercial OK | `~3.0–4.2 GB` RAM | **Practical on 16 GB RAM (`~8–14 tok/s`)** | **Best sustainable post-Azure offline contextual translator & style generator**: supports structured JSON, Arabic Fiqh context, Bangladeshi Bangla (`বাংলা`), and tool calling under Apache-2.0. |
| `Qwen/Qwen2.5-7B-Instruct-GGUF` (`Q4_K_M`, `~4.7 GB`) | 7B GGUF LLM | **Apache-2.0** — Commercial OK | `~6.2–7.0 GB` RAM | **Usable (`~4–6 tok/s`, runs sequentially after ASR)** | Higher translation quality for classical Arabic & Bangla; fits inside 16 GB RAM when ASR weights are unloaded first. |
| `tencent/Hunyuan-MT-7B` | 7B dedicated MT (`~4.5 GB` Q4) | **Tencent Hunyuan Open License** (check commercial cap) | `~6.0 GB` RAM | **Cloud free on SiliconFlow; borderline heavy on CPU** | High-quality dedicated MT model usable free via hosted SiliconFlow utility tier. |

---

## 3. Sustainable Post-Azure-Expiry Architecture for Bayan Studio V9+

After Azure's promotional credit expires (`January 8, 2027`), Bayan Studio remains **100% `$0/month` operational** with zero service interruption:

1. **Primary Cloud ASR (`$0` forever):** Groq `whisper-large-v3-turbo` (`28,800 sec/day`, MIT) + Cloudflare Workers AI `@cf/openai/whisper-large-v3-turbo` (`10,000 Neurons/day`, ZDR) + Alibaba Cloud Singapore `qwen-audio-3.1-asr-flash` (1M free quota with `Stop-on-Exhaust` through `2027/03/23`).
2. **Primary Cloud Contextual Translation (`$0` forever):** Groq (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `llama-3.3-70b-versatile`) + Cloudflare Workers AI ZDR (`llama-3.3-70b-instruct-fp8-fast`, `mistral-small-3.1-24b-instruct`, `llama-4-scout`) + opt-in Google Gemini Flash-Lite & OpenRouter `:free`.
3. **Zero-Cost Local Desktop Backup (`$0` forever on i5-8265U / 16 GB RAM):** `faster-whisper-large-v3-turbo` (`INT8`, MIT, `~2 GB` RAM) + `Qwen2.5-3B-Instruct` / `Qwen3-4B` (`Q4_K_M` GGUF, Apache-2.0, `~3.5 GB` RAM) — commercially safe, offline-capable, and completely independent of any cloud trial.
