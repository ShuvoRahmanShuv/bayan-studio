# Bayan Studio — Local Open-Source AI Model Comparison Report

**Test Machine:** HP EliteBook 840 G6 (Intel Core i5-8265U, 4C/8T CPU-only, 16 GB RAM, Intel UHD 620, Windows 11)  
**Inference Engine:** Pure `CTranslate2 4.9.2` (`int8` CPU quantization) + `faster-whisper 1.2.1` + Rust `tokenizers 0.23.3` (zero PyTorch bloat, zero NVIDIA GPU required, zero cloud APIs).  
**Test Condition:** Strict Offline Mode locked (`offline_mode=true`); all weights pre-verified via SHA-256 `bayan_manifest.json`.

---

## 1. Speech Recognition (ASR) Model Comparison

| Model | Repo ID | License | Disk Size | Est. RAM | Measured CPU Speed (i5-8265U) | Arabic MSA | Arabic Dialects | Urdu (`ur`) | Bengali (`bn`) Script | Recommended Use |
|---|---|---|---:|---:|---|---|---|---|---|---|
| **Whisper Tiny** | `Systran/faster-whisper-tiny` | MIT | `75 MB` | `~320 MB` | Very fast (~0.2× RT) | Basic | Weak | Weak | Broken | Instant smoke tests / English drafts |
| **Whisper Base** | `Systran/faster-whisper-base` | MIT | `141 MB` | `~460 MB` | Fast (~0.35× RT) | Light | Weak | Weak | Broken | Lightweight English / short MSA |
| **Whisper Small** | `Systran/faster-whisper-small` | MIT | `463.7 MB` | `~900 MB` | Fast (`~10–21 s` for 5–12 s clip) | Good (`5.6%` WER modern; misses `ابن تيمية` -> `تينية`) | Egyptian `41.2%` WER; Gulf `12.5%` | `14.3%` WER / `4.0%` CER | **Devanagari (`100%` CER)** — blocked by validator | Fast CPU option for clean MSA & English |
| **Whisper Medium** | `Systran/faster-whisper-medium` | MIT | `1,459.7 MB` | `~1.95 GB` | Moderate (`~20–26 s` warm) | Good (misses `ابن تيمية`/`حران`) | Egyptian `35.3%` WER; Gulf `12.5%`; **Levantine best (`9.7%` CER)** | **7.1% WER / 2.0% CER** | **Devanagari (`100%` CER)** — blocked by validator | Strong Levantine Arabic & Urdu |
| **Whisper Large v3 Turbo ★ (Default)** | `mobiuslabsgmbh/faster-whisper-large-v3-turbo` | MIT | `1,546.5 MB` | `~2.10 GB` | Balanced-Large (`~28–34 s` warm; `92 s` audio in `243 s` = `2.6×` RT incl. NLLB) | **Best (`0.0%` WER modern; exact `ابن تيمية`, `حران`, `661 للهجرة`)** | **Gulf `6.2%` WER (`1.5%` CER); Egyptian `23.5%` WER (`5.3%` CER)** | **7.1% WER / 2.0% CER** | **Native Bengali script (`19.3%` CER)** | **Best overall local default** for Arabic MSA, Gulf/Egyptian dialects, Urdu, Persian, Turkish & Bengali |

> **Critical Decoder Finding (`large-v3-turbo`):** OpenAI distilled `large-v3-turbo` down to 4 decoder layers optimized for transcription, NOT `task="translate"`. Bayan Studio enforces this in both backend validation and the UI by pairing `large-v3-turbo` automatically with **Local NLLB-200** neural translation.

---

## 2. Head-to-Head Measured Accuracy (WER / CER)

All measurements run under Strict Offline Mode (`offline_mode=true`) on identical audio/video fixtures:

| Benchmark Clip | `small` + `whisper_direct` | `small` + `local_nllb` | `medium` + `local_nllb` | `large-v3-turbo` + `local_nllb` |
|---|---|---|---|---|
| **Arabic MSA — Historical MP4 (`ابن تيمية`, `حران`, `661`)** | WER `20.8%` / CER `16.8%` (`22.9 s`) | WER `20.8%` / CER `16.8%` (`21.0 s`) | WER `20.8%` / CER `16.8%` (`50.4 s`*) | **WER `16.7%` / CER `15.8%`** (`69.3 s`*) — exact proper nouns & `661` |
| **Arabic Dialect — Egyptian (`ar-eg`)** | WER `41.2%` / CER `12.0%` (`13.3 s`) | WER `41.2%` / CER `12.0%` (`11.1 s`) | WER `35.3%` / CER `5.3%` (`24.6 s`) | **WER `23.5%` / CER `5.3%`** (`29.9 s`) |
| **Arabic Dialect — Gulf (`ar-gulf`)** | WER `12.5%` / CER `2.9%` (`12.7 s`, 1 empty slot) | WER `12.5%` / CER `2.9%` (`10.8 s`) | WER `12.5%` / CER `2.9%` (`23.2 s`) | **WER `6.2%` / CER `1.5%`** (`29.1 s`) |
| **Arabic Dialect — Levantine (`ar-lev`)** | WER `43.8%` / CER `13.9%` (`12.5 s`, 1 empty slot) | WER `43.8%` / CER `13.9%` (`11.4 s`) | **WER `43.8%` / CER `9.7%`** (`21.9 s`) | WER `62.5%` / CER `18.1%` (`29.1 s`) |
| **Urdu RTL (`ur`)** | WER `14.3%` / CER `4.0%` (`12.7 s`) | WER `14.3%` / CER `4.0%` (`9.5 s`) | **WER `7.1%` / CER `2.0%`** (`20.5 s`) | **WER `7.1%` / CER `2.0%`** (`27.8 s`) |
| **Bengali (`bn`)** | CER `100%` (Devanagari, flagged) | CER `100%` (blocked by guard) | CER `100%` (blocked by guard) | **CER `19.3%` (Native Bengali `বাংলা`)** (`33.9 s`) |

*\*First job in a config includes cold model weight loading from SSD into RAM.*

---

## 3. Local Neural Translation Model Evaluation

| Engine / Model | Repo ID | License | Disk Size | Speed on i5-8265U | Arabic Dialect Tags | Quality Summary |
|---|---|---|---:|---|---|---|
| **NLLB-200 Distilled 600M (`int8` CT2) ★ (Default)** | `JustFrederik/nllb-200-distilled-600M-ct2-int8` | `CC-BY-NC-4.0` | `617.4 MB` | `~0.4–1.5 s` / segment | `arb_Arab` (MSA), `arz_Arab` (Egyptian), `ars_Arab` (Gulf/Najdi), `apc_Arab` (Levantine) | **Best speed-to-quality ratio on CPU.** Produces natural English across MSA, Gulf, Egyptian, Urdu, Persian, and Turkish, with exact 1-to-1 segment alignment and zero dropped slots. |
| **NLLB-200 Distilled 1.3B (`int8` CT2)** | `JustFrederik/nllb-200-distilled-1.3B-ct2-int8` | `CC-BY-NC-4.0` | `1,341 MB` | `~0.9–2.5 s` / segment | Same 200 FLORES-200 languages | Selectable in Model Manager for higher literary/scholarly fluency when extra RAM (`~1.85 GB`) is available. |
| **Whisper Direct Translate (`task="translate"`)** | Built into `whisper-small`/`medium` | `MIT` | `0 MB` extra | Full second Whisper pass (`~8–25 s`) | None (single `ar` tag) | Faster than downloading a separate translator for `small`, but frequently misaligns segment counts, hallucinates idioms (`Shulounika`, `661 B.C.`), and does not work on `large-v3-turbo`. |
| **M2M100 418M (`int8` CT2) *(Evaluated Alternative)*** | `jncraton/m2m100_418M-ct2-int8` | `MIT` | `~450 MB` | Fast CPU | Generic `ar` only (no dialect tags) | Noted for commercial-redistribution scenarios requiring MIT licensing instead of `CC-BY-NC-4.0`; lower Arabic dialect accuracy than NLLB-200. |

---

## 4. Recommended Defaults for HP EliteBook 840 G6 (i5-8265U, 16 GB RAM)

- **Default Production Stack (Pre-cached Offline):** `whisper-large-v3-turbo` (`int8` CPU) + `nllb-200-600m-int8` (`int8` CPU). Delivers the highest accuracy across Arabic MSA (`0.0%` WER), Gulf Arabic (`1.5%` CER), Egyptian Arabic (`5.3%` CER), Urdu (`2.0%` CER), Persian (`2.2%` CER), Turkish (`0.0%` CER), and native Bengali script (`19.3%` CER) while fitting comfortably inside `~3.0 GB` combined RAM on a 16 GB machine.
- **Fast Draft Alternative (Pre-cached Offline):** Switch ASR to `whisper-small` + `nllb-200-600m-int8` when you want ~2.5× faster turnaround on clean MSA or English recordings.
- **Levantine Dialect Tip (Pre-cached Offline):** On Syrian/Levantine colloquial audio, `whisper-medium` + `nllb-200-600m-int8` (`ar-lev` / `apc_Arab`) outperformed `large-v3-turbo` (`9.7%` vs `18.1%` CER) and is also cached ready offline.
