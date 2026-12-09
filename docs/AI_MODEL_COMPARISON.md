# AI Speech Recognition & Translation Model Comparison (Local & Cloud)

**Target Hardware Constraints:** Intel Core i5-8265U (4C/8T CPU-only, 16 GB RAM, Intel UHD 620, Windows 11, no NVIDIA GPU).  
**Primary Domain Priorities:** Arabic MSA, regional Arabic dialects (Egyptian, Gulf, Levantine, Moroccan), Urdu, Persian, Bengali, Turkish, Hindi, English -> accurate contextual English (or selectable target language) subtitles with word-level timestamps.

---

## 1. Open-Source Local ASR & Alignment Architectures

| Architecture / Model | Params / Size | Word Timestamps | Arabic MSA & Dialects | CPU Viability (i5-8265U, 16 GB RAM) | Verdict for Bayan Studio |
|---|---|---|---|---|---|
| **faster-whisper `large-v3-turbo` (`int8` CT2) ★** | 809M (`1,547 MB` disk, `~2.1 GB` RAM) | Native DTW cross-attention (`word_timestamps=True`) | **Best local balance:** `0.0%` WER MSA, `6.2%` Gulf, `23.5%` Egyptian, `7.1%` Urdu, native Bengali (`19.3%` CER) | **Practical (`~2.6×` RT incl. NLLB)** | **Selected Default ASR** (4-layer decoder runs ~4–6× faster than full `large-v3` while keeping `large-v3`'s 128-mel encoder) |
| **faster-whisper `large-v3` (`int8` CT2)** | 1.55B (`~3.0 GB` disk, `~3.8 GB` RAM) | Native DTW | Marginally stronger on rare dialects than turbo (~1–3% WER), supports built-in `task="translate"` | **Slow on i5-8265U (`~6–10×` RT)** | Supported as optional high-accuracy tier in Model Manager; too slow for default CPU workflow |
| **faster-whisper `medium` (`int8` CT2)** | 769M (`1,460 MB` disk, `~1.95 GB` RAM) | Native DTW | Strong Urdu (`7.1%` WER) & Levantine (`9.7%` CER); outputs Devanagari on Bengali | Moderate (`~2.0×` RT) | **Cached offline** as Dialect/Levantine alternative |
| **faster-whisper `small` (`int8` CT2)** | 244M (`464 MB` disk, `~0.9 GB` RAM) | Native DTW | Good clean MSA (`5.6%` WER), weak Egyptian (`41.2%` WER), broken Bengali script | **Fast (`~1.0–1.5×` RT)** | **Cached offline** as Resource-Friendly Fast Draft profile |
| **WhisperX (Whisper + `wav2vec2` Forced Alignment)** | Whisper + ~1.2 GB PyTorch + per-language wav2vec2 (`~1.2 GB` each) | Phoneme-level wav2vec2 forced alignment (~50 ms precision) | Same ASR WER as Whisper; tighter word boundaries for rapid speech | **Heavy on CPU-only laptop** (requires full 2.5 GB PyTorch stack + per-language wav2vec2 downloads) | Evaluated: `faster-whisper` native `word_timestamps=True` + our pause-aware segment splitter achieves clean subtitle sync without 2.5 GB PyTorch bloat |
| **Meta SeamlessM4T v2 Large** | 2.3B (`~9.2 GB` FP32 / `~4.6 GB` FP16 PyTorch) | No native word-level timestamps | Strong direct speech-to-text translation; requires fine-tuning for sub-dialects (NADI benchmarks) | **Impractical on CPU-only 16 GB laptop** (heavy PyTorch RAM + very slow CPU inference, no CTranslate2 int8 ecosystem) | Not chosen for CPU default; cascaded `large-v3-turbo` + `NLLB-200 CT2 int8` gives word timestamps + editable original transcript + 6× lower RAM |

---

## 2. Open-Source Local Translation Architectures

| Translation Engine | License | Disk / RAM | Dialect & Glossary Control | Speed on i5-8265U | Verdict |
|---|---|---|---|---|---|
| **NLLB-200 Distilled 600M (`CTranslate2 int8`) ★** | `CC-BY-NC-4.0` | `617 MB` / `~950 MB` | **200 languages** including dedicated `arb_Arab` (MSA), `arz_Arab` (Egyptian), `ars_Arab` (Gulf/Najdi), `apc_Arab` (Levantine), `ary_Arab` (Moroccan), `urd_Arab`, `pes_Arab`, `ben_Beng` + **Bayan Glossary post-alignment** | **Fast (`~0.4–1.2 s` / segment)** | **Selected Default Translator** — zero PyTorch, works with `large-v3-turbo`, supports multi-target output |
| **NLLB-200 Distilled 1.3B (`CTranslate2 int8`)** | `CC-BY-NC-4.0` | `1,341 MB` / `~1.85 GB` | Same 200 FLORES-200 tags, richer literary/scholarly phrasing | Moderate (`~0.9–2.5 s` / segment) | Optional Higher-Accuracy tier in Model Manager |
| **Whisper Direct (`task="translate"`)** | `MIT` | `0 MB` extra | Single `ar` tag only; **unsupported on `large-v3-turbo`**; misaligns segment counts & hallucinates `661 للهجرة` -> `661 B.C.` | Full second Whisper pass (`~8–25 s`) | Secondary offline fallback only for `small`/`medium` |
| **M2M100 418M (`CTranslate2 int8`)** | `MIT` | `~450 MB` / `~800 MB` | Generic `ar` only (no Arabic dialect codes), weaker idiomatic English than NLLB-200 | Fast | Documented MIT-licensed commercial alternative if `CC-BY-NC-4.0` cannot be used |

---

## 3. Cloud Speech & Translation APIs (Current Capabilities, Pricing & Privacy)

Local models remain Bayan Studio's **zero-cost, offline default**. The table below summarizes verified public capabilities and pricing for optional modular cloud extensions (never activated without explicit user opt-in and user-supplied credentials):

| Provider | Arabic & Dialect Support | Word Timestamps | Diarization | Translation | Indicative Pay-As-You-Go Pricing | Free Tier / Credits | Privacy / Policy Notes |
|---|---|---|---|---|---|---|---|
| **Deepgram (Nova-3)** | Dedicated multilingual & Arabic dialect model (MENA/Gulf/North Africa) | Yes (native JSON) | Yes | Code-switching native; text translation paired via LLM/NLLB | `~$0.258 / hr` (`$0.0043 / min` pre-recorded base) | `~$200` one-time developer sign-up credit | Zero-data-retention opt-in available on enterprise/API tiers |
| **AssemblyAI (Universal)** | Strong multilingual + code-switching (`language_detection_options`) | Yes (per-word ms + confidence) | Yes (`speaker_labels`) | Pair with NLLB/LLM or AssemblyAI Speech Understanding | `~$0.21 / hr` pre-recorded core | `~$50` initial free trial credit | Audio deleted after processing per retention policy |
| **Google Cloud STT (V2 / Chirp)** | Explicit regional locales (`ar-EG`, `ar-SA`, `ar-AE`, `ar-MA`, `ar-LB`, etc.) | Yes (`word_time_offsets`) | Yes | Pairs with Cloud Translation API v3 | `~$0.96 / hr` (`$0.016 / min` Standard V2) | **Always-Free: 60 min / month** | Google Cloud data-processing terms (no training on customer data by default) |
| **Microsoft Azure Speech** | Deep MENA regional Arabic locales (`ar-EG`, `ar-SA`, `ar-AE`, `ar-SY`, `ar-MA`, etc.) | Yes (`OutputFormat.Detailed`) | Yes | **Native real-time Speech Translation** | `~$0.18 / hr` (Batch) to `~$1.00 / hr` (Real-time) | **F0 Free Tier: 5 hrs / month (12 months)** | Microsoft enterprise privacy compliance |

### Recommended Provider Routing in Bayan Studio v3
- **Default (Free, Private, 100% Offline):** `faster-whisper large-v3-turbo` (`int8` CPU) + `NLLB-200 600M` (`int8` CT2) + **Custom Glossary Engine**.
- **Resource-Friendly Mode (Offline):** `faster-whisper small` + `NLLB-200 600M`.
- **Optional Modular Cloud Extensions (Opt-In Only):** Clean provider interfaces exist in `backend/app/providers/` for `DeepgramProvider` (Nova-3), `AssemblyAIProvider`, `OpenAIProvider`, and `GeminiProvider` — disabled by default so private videos never leave the user's machine unless explicitly enabled.
