# Technical Architecture — Independent Multilingual Speech Transcription & Translation System

## 1. Architectural Goals
Design a clean-room, production-grade, vendor-independent web application that reproduces and improves upon the speech transcription and translation capabilities discovered in `com.pixsterstudio.captions` without copying any proprietary code, credentials, branding, or private backend dependencies.

Core design principles:
1. **Strict Separation of Concerns:** Audio preprocessing, ASR inference, language detection, translation, segmentation/formatting, storage, and subtitle export live in isolated backend modules behind clean Python abstract interfaces.
2. **Local-First + Cloud-Pluggable AI:** Runs 100% locally on CPU via `faster-whisper` (`int8` quantized CTranslate2) with zero API keys required, while supporting drop-in cloud providers (**AssemblyAI Universal**, **OpenAI Whisper + GPT**, **Google Gemini**) configured exclusively via backend environment variables.
3. **Meaning-Preserving Arabic-to-English Fidelity:** Decouples verbatim original-language transcription (preserving Arabic/Urdu/Persian RTL script) from idiomatic English translation, with dedicated prompts that preserve proper nouns, dates, numbers, religious/historical terminology, and uncertainty markers (`[inaudible]`).
4. **Resilient Long-Media Handling:** Handles both audio and video inputs, validates streams via `ffprobe`, normalizes to `16 kHz` mono PCM WAV, chunks long media with overlap, stitches timestamps monotonically, and supports cancellation and retry.

---

## 2. System Component Diagram

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Frontend Web App (Vite + TypeScript + Modern CSS)                         │
│  - Drag-and-drop Upload & Browser MediaRecorder Microphone Capture         │
│  - Provider / Model / Source Language / Target Language Controls           │
│  - Live Job Progress, Cancel & Retry Controls                              │
│  - Synced Audio/Video Player + Side-by-Side Original (RTL) & English View  │
│  - Inline Segment Editor, Live Search, Copy, TXT / SRT / VTT Export        │
│  - Persistent History Sidebar with Reload & Delete                         │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ REST JSON + Multipart Upload (/api/*)
┌───────────────────────────────▼────────────────────────────────────────────┐
│  Backend API Service (Python 3.12 + FastAPI + Uvicorn)                     │
│  ┌─────────────────────┐  ┌─────────────────────────────────────────────┐  │
│  │ AudioProcessor      │  │ JobOrchestrator (Async Background Workers)  │  │
│  │ - Format validation │  │ - Stage tracking & cooperative cancellation │  │
│  │ - ffprobe metadata  │  │ - Retry from uploaded media                 │  │
│  │ - 16kHz mono WAV    │  └──────────────────────┬──────────────────────┘  │
│  │ - Overlap chunking  │                         │                         │
│  └─────────────────────┘                         ▼                         │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │ Modular Provider Registry (providers/)                                │ │
│  │  ASR Providers (ASRProvider ABC):                                     │ │
│  │   - local_whisper.py  -> faster-whisper (CTranslate2 int8 CPU)        │ │
│  │   - assemblyai.py     -> AssemblyAI /v2/upload + /v2/transcript       │ │
│  │   - openai_provider.py-> OpenAI Audio Transcriptions API              │ │
│  │   - gemini_provider.py-> Google Gemini multimodal audio transcription │ │
│  │  Translation Providers (TranslationProvider ABC):                     │ │
│  │   - whisper_direct    -> Local faster-whisper task="translate"        │ │
│  │   - openai_translate  -> GPT-4o-mini meaning-preserving JSON pass     │ │
│  │   - gemini_translate  -> Gemini 2.5 Flash dialect-aware JSON pass     │ │
│  │   - identity          -> Bypass when source == target ("en" -> "en")  │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌────────────────────┐  │
│  │ SubtitleFormatter   │  │ Exporter            │  │ SQLite Storage     │  │
│  │ - Pause/length split│  │ - TXT / SRT / VTT   │  │ - jobs table       │  │
│  │ - BiDi/RTL sanitize │  │ - Original/EN/Dual  │  │ - segments table   │  │
│  └─────────────────────┘  └─────────────────────┘  └────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Data Models & API Contract

### 3.1 Canonical Segment Schema
Every ASR provider normalizes its native response into a single internal structure (analogous in role to, but cleaner and more expressive than, `DeepgramShaper`):
```json
{
  "id": 1,
  "index": 0,
  "start": 0.0,
  "end": 4.32,
  "speaker": "Speaker A",
  "original_text": "السلام عليكم ورحمة الله وبركاته",
  "translated_text": "Peace, mercy, and blessings of God be upon you.",
  "confidence": 0.94
}
```

### 3.2 REST Endpoints
- `GET /api/health` — Backend status, FFmpeg availability, configured local/cloud providers, and verified language catalog.
- `POST /api/jobs` — Upload audio/video file (multipart) with `asr_provider`, `asr_model`, `translation_provider`, `source_language` (`auto` or ISO code), `target_language` (default `en`), `enable_diarization`, and `chunk_seconds`. Returns `202 Accepted` with `job_id`.
- `GET /api/jobs` — List transcription history (supports `?q=` full-text search across filenames, original transcripts, and English translations).
- `GET /api/jobs/{job_id}` — Fetch job status, stage, progress percent, detected language + probability, media duration, error message, and ordered segments.
- `GET /api/jobs/{job_id}/media` — Stream stored source audio/video for synchronized browser playback (with range-request support).
- `PATCH /api/jobs/{job_id}/segments/{segment_id}` — Persist inline edits to `original_text`, `translated_text`, or `speaker`.
- `POST /api/jobs/{job_id}/cancel` — Cooperatively cancel an active job.
- `POST /api/jobs/{job_id}/retry` — Re-run a failed or cancelled job (optionally overriding provider/language settings).
- `GET /api/jobs/{job_id}/export?format=srt|vtt|txt&track=english|original|bilingual` — Download formatted transcript/subtitles with UTF-8 encoding.
- `DELETE /api/jobs/{job_id}` — Delete job record, segments, and stored media files from disk.

---

## 4. Security & Configuration Design
- **Zero Client-Side Secrets:** All third-party API keys (`ASSEMBLYAI_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) live strictly in server-side `.env` (gitignored; documented in `.env.example`). The frontend only receives boolean `configured: true/false` flags from `/api/health`.
- **Upload Boundary Validation:** Enforces extension allowlist, non-empty size bounds (configurable max upload MB), randomized UUID storage filenames (preventing path traversal), and `ffprobe` container verification before decoding.
- **No Unsanitized HTML Injection:** All transcript and translation strings are rendered safely via DOM text APIs (`textContent`), never `innerHTML`.

---

## 5. Model & Provider Trade-Off Comparison

| Option | Deployment | Arabic & Dialect Quality | Word/Segment Timestamps | Speaker Diarization | Speed (i5-8265U CPU / Cloud) | Cost & License |
|---|---|---|---|---|---|---|
| **faster-whisper `small` (`int8`)** | Local CPU (Offline) | Solid for MSA & clear speech; weaker on heavy regional dialects | Yes (segment + word) | Not native (optional external) | ~0.6–1.5x realtime on 4-core CPU | Free / MIT (CTranslate2 + Whisper) |
| **faster-whisper `medium` / `large-v3-turbo` (`int8`)** | Local CPU/GPU | Very strong MSA + good Gulf/Levantine/Egyptian ASR; `large-v3-turbo` shines on Arabic | Yes (segment + word) | Not native | Slower on CPU (~2–5x realtime); fast on GPU | Free / MIT |
| **AssemblyAI Universal** | Cloud REST API | High multilingual accuracy + `code_switching` for Arabic/English mixes | Native word-level ms | Native `speaker_labels` | Fast async cloud (~5–15% of audio duration) | Pay-per-audio-hour (commercial API) |
| **OpenAI Whisper / `gpt-4o-transcribe` + `gpt-4o-mini`** | Cloud REST API | Strong MSA & dialect ASR; excellent natural English translation preserving Islamic/historical terms | Yes (`verbose_json` / segment) | `gpt-4o-transcribe-diarize` | Fast cloud REST | Pay-per-minute + token pricing |
| **Google Gemini 2.5 Flash** | Cloud Multimodal API | Excellent Arabic dialect comprehension + simultaneous contextual English translation | Segment-level timestamps | Prompt-guided speaker labels | Very fast cloud | Free tier / low token pricing |
