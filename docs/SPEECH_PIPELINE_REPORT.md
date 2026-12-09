# Speech Processing Pipeline Report — End-to-End Audio, Timing & Export Flow

## 1. End-to-End Pipeline Observed in `com.pixsterstudio.captions` (v3.9.3)

```text
[User Video / Media URI]
   │
   ▼  MediaSourceUriResolver + copyFile$2 (cache staging)
   │  (Optional trim duration applied)
   ▼  MobileFFmpeg via FfmpegExecutionCoordinator (priority 80)
      ffmpeg -y -i <input> -vn -acodec libmp3lame -ar 16000 -ac 1 -q:a 3 <Audio.mp3>
   │
   ├──────────────────────────────┐
   ▼  Primary: OLD_API            ▼  Fallback: ASSEMBLY (on empty b64 or OLD_API error)
   mp3ToBase64 (Base64 string)    SHA-256 hash + Raw binary upload (application/octet-stream)
   Firebase Auth (anonymous OK)   Firebase getAssemblyAiKey -> cached in assemblyai_secure_prefs
   Firebase callable:             AssemblyAI REST:
     generateCaptionsSecure         POST upload -> POST transcript (universal, lang_detect, code_switching)
     model="nova"                   GET transcript poll every 2,000 ms (30 min max)
   │                              DeepgramShaper.e() -> Deepgram-shaped SpeechToTextResponse
   │                              HiMrImeTransliterator.c() (if hi/mr detected)
   └──────────────┬───────────────┘
                  ▼
     [Unified SpeechToTextResponse: Words + Sentences + Paragraphs + Detected Language]
                  │
                  ▼  (If target translation language selected)
     AIViewModel.translateJsonStructure() -> Firebase callable: processContent
     Model: TagsResponse.aiTranslateModelName || "gpt-4o-mini" (max_tokens: 15000, timeout: 300s)
     Preserves sentence start/end timestamps while replacing sentence "text" values
                  │
                  ▼
     [AutoCaptionsFragment / EditCaptionsFragment]
     - Inline word/sentence editing & timeline mapping (CaptionTimelineMapper)
     - RTL BiDi handling (AssRtlUtilsKt for ar, fa, ur, ps, sd, he, yi)
     - ASS subtitle generation & burn-in (AutoCaptionsAssGenerationUtils + MobileFFmpeg)
     - Transcript export (DownloadTranscriptBottomSheetFragment + TranscriptExportEntryKt -> SRT / TXT)
```

---

## 2. Stage-by-Stage Technical Evidence

### 2.1 Audio Extraction & Preprocessing
- **STT Audio Extraction (`GenerateCaptionsFragment$singleVideoSend$1.invokeSuspend`, `ev_e25ce7a5c8e4f520c5a6d075d44b4db693dc9a480c11a74f9c0250d3beae6d51`):**
  - Command: `["-y", "-i", inputPath, "-vn", "-acodec", "libmp3lame", "-ar", "16000", "-ac", "1", "-q:a", "3", outputMp3Path]`.
  - Technical choices: Strips video (`-vn`), downsamples to `16 kHz` speech band (`-ar 16000`), mixes down to mono (`-ac 1`), encodes VBR MP3 (`libmp3lame -q:a 3`) for compact upload over mobile networks and Base64 payload transport.
- **Editor Imported Audio Normalization (`EditorAudioExtractor.b`, `ev_486da3ed6a735fa833f0bd130c2d580d680a5c5e6bdef39900517a36f762ebe9`):**
  - Separate higher-quality path for editor audio tracks: `["-y", "-i", inPath, "-map", "0:a:0", "-vn", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", outM4aPath]`, followed by stream probing (`Probe`).
- **Video Upload Compression (`GenerateCaptionsFragment.k`, `ev_71e1dd5cf4e964bea5c5ec2dec21d6b346fbb331d05e644a1d80b06483e848b5`):**
  - For video-based cloud tools (Remove BG / Video Enhance / Denoise), files exceeding size threshold `f0` undergo two-tier FFmpeg compression (`1280px @ 24fps, crf 28, 96k mono AAC` -> fallback `960px @ 24fps, crf 30, 80k mono AAC`).
- **Chunking Observation:**
  - Static inspection of `GenerateCaptionsFragment` and `HomeLiveDataSource` shows **no client-side audio chunking** for STT: the full extracted MP3 is encoded in one shot (Base64 for `OLD_API`, single binary upload for `ASSEMBLY`). Large recordings risk hitting Firebase callable payload limits on `OLD_API`, which helps explain why empty Base64 / `OLD_API` errors fail over directly to `ASSEMBLY` binary upload.

### 2.2 Segmentation, Timestamps & Reading Pace
- **`DeepgramShaper.e` (`ev_70c43cdecef440146ebec0832bc58c83e800c9ec86793612aedb923628a4e5cb`):**
  - Word timestamps are stored in fractional seconds (`double`).
  - Sentence boundary rules: terminal punctuation regex, adaptive pause threshold `clamp(P90(inter_word_gap), 0.28s, 1.2s)` with `>= 3` words, hard cap `28` words or `8.0 s`.
  - Paragraph boundary rules: adaptive pause threshold `clamp(P85(inter_sentence_gap), 0.45s, 2.5s)`, hard cap `8` sentences or `18.0 s`.
- **Caption Display Pace Constants (`Constants`, `ev_005a5c051dfa907ad6e6af79f3b4dfef3726569120f5f1ce20ea5979185c9d38`):**
  - Minimum readable chunk duration: `450 ms`.
  - Reading pace window: `1.6` to `4.2` words/sec (fallback `2.8` wps).

### 2.3 Multilingual, Arabic & RTL Handling
- **Translation Target Catalog (`DataUtils.f7108f`, `ev_4314c624bad3a28f7ea69f35529cd6d2b456a72f2f689934bb93fb16f3328efe`):**
  - 43 entries including Arabic (`ar`), Urdu (`ur`), Persian (`fa`), Pashto (`ps`), Turkish (`tr`), Hebrew (`he`), Yiddish (`yi`), Hindi (`hi`), Hinglish (`hi-Latn`), Indonesian/Bahasa (`id`), Malay (`ms`), English (`en`), French (`fr`), Spanish (`es`), German (`de`), Russian (`ru`), Korean (`ko`), etc.
  - Notably absent from `DataUtils.f7108f`: Bengali (`bn`), Japanese (`ja`), Chinese (`zh`).
- **RTL Rendering & BiDi Controls (`AssRtlUtilsKt.<clinit>`, `ev_c46f4798c08fb293583800745189206ce3f63432d3ed7bce4c57618ca2d28da0`):**
  - Explicit RTL ISO set: `{"ar", "fa", "ur", "ps", "sd", "he", "yi"}`.
  - Strips/sanitizes stray Unicode directional control characters via `[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]` before shaping ASS caption lines.
- **No-Speech Error Handling (`ev_2888f62ac7fa7f8030fceae48e431df9b4ff5d7dce34f00fb63de34d1c93df8c`):**
  - Explicitly detects AssemblyAI error strings `"no spoken audio"` and `"language_detection cannot be performed"` and shows a dedicated no-speech state instead of a generic failure.

### 2.4 Export Pipeline
- `DownloadTranscriptBottomSheetFragment` (`ev_a9c6e6a2d341f59ee2e29b74bffb859187fb658aca81539533a3354f21c76a5`) offers two transcript download modes (`Boolean.TRUE` / `Boolean.FALSE` -> SRT with MIME `application/x-subrip` and TXT with MIME `text/plain`, `ev_5da91c53d200a349c2b296acd22b1347de2d81d58e3aba81835bda3610976c13`), built from `TranscriptExportEntryKt.transcriptExportEntries` (`ev_ac2d82357636614db8b8a11326017a03e9cff4f864c57ce060743b5c9294a9df`), flattening line breaks and dropping empty entries.
- Video burn-in exports `video/mp4` via `CaptionExportCoordinator` + `AutoCaptionsAssGenerationUtils` + MobileFFmpeg.

---

## 3. Improvements Engineered Into Our Independent Pipeline
Compared to the reference Android app, our independent clean-room system improves the speech pipeline in five concrete ways:
1. **True Long-Audio Chunking:** Instead of single-shot Base64 payloads, our FFmpeg pipeline extracts `16 kHz` mono PCM WAV (`pcm_s16le`), detects duration, and splits long audio into overlapping VAD/time-bounded chunks with accurate timestamp offset stitching.
2. **Bilingual Side-by-Side Output:** Captions AI overwrites captions in-place when translating. Our app preserves **both** the original-language transcript (with proper RTL rendering for Arabic/Persian/Urdu) and the natural English translation side by side, plus exports Original, English, or Bilingual TXT/SRT/VTT.
3. **Speaker Diarization Support:** Supports optional speaker labels cleanly across provider responses (AssemblyAI `speaker_labels`, Gemini speaker attribution, and heuristic/diarized segment metadata).
4. **Local + Cloud Execution:** Works 100% offline with `faster-whisper` (`int8` quantized CPU inference) as well as cloud providers (`AssemblyAI`, `OpenAI`, `Gemini`) with zero hardcoded keys.
5. **Expanded Verified Language Support:** Explicitly adds Bengali (`bn`) alongside Arabic (`ar`), Urdu (`ur`), Persian (`fa`), Turkish (`tr`), Hindi (`hi`), Indonesian (`id`), English (`en`), French (`fr`), and Spanish (`es`).
