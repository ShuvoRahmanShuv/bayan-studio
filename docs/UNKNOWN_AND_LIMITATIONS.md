# Unknowns, Limitations & Verification Boundaries

This document explicitly separates what was proven by static artifact inspection from what could not be observed or recovered, in accordance with strict evidence-first reverse-engineering standards.

---

## 1. Inaccessible Server-Side Internals (Not Recovered)
Because `com.pixsterstudio.captions` executes all AI inference remotely, the following server-side components do not exist in the APK and **were not recovered**:

1. **Firebase Cloud Function Source Code:**
   - `generateCaptionsSecure` (invoked by `HomeLiveDataSource.callSpeechToTextApi` with `model = "nova"`): Server-side upstream URL, exact Deepgram model revision (`nova-2`, `nova-3`, or custom parameters like `smart_format` / `detect_language` / `diarize`), audio size caps, and error mapping are unknown.
   - `processContent` (invoked by `AIRepository.processContent` with `model = "gpt-4o-mini"`): Server-side system prompt wrappers, temperature/top-p parameters, token billing/quota enforcement, and whether non-OpenAI fallback LLMs exist behind `processContent` are unknown.
   - `getAssemblyAiKey` (invoked by `AssemblyAiKeyRemote.a`): Server-side key rotation policy, scoped vs. shared account credentials, and per-user rate limits are unknown.
2. **Backend GPU Inference Workers (Out of Speech-Translation Scope):**
   - Exact model weights and server containers behind `RunPodApiService` (Audio Denoise and Video Background Removal) and `VideoEnhanceApiService` (Real-ESRGAN upscaling) run on remote servers and are inaccessible.
3. **Firebase Remote Config / Firestore Live Values:**
   - Live runtime values of `TagsResponse` (`aiTranslateModelName`, `freeModelName`, `premiumModelName`, `strategyManager`) are fetched at runtime from Pixster Studio's backend. Static inspection confirms only the schema (`ev_6519f009d3d45291fcec818d33e5906638b55a0fdec83e2953ba6753ca612eb2`) and the hardcoded fallback `"gpt-4o-mini"` (`ev_0eaa0329144a4e4a57a3acdf0aad1d0a57842dbed02e678304f98390e6f112ca`).

---

## 2. Static Analysis Limitations Observed During REA Investigation
1. **Emulator Runtime Observation Unavailable:**
   - `adb devices -l` returned zero attached emulators/devices during inspection. Consequently, live network capture, live UI screenshots, and runtime execution of the reference app on controlled test audio were **not performed** in this session.
   - No attempt was made to bypass Google Play PairIP (`libpairipcore.so` + 30 `\x00IAP` asset blobs), billing paywalls, or TLS controls, and no unauthorized requests were sent to Pixster Studio endpoints.
2. **Partial String/Control-Flow Obfuscation (R8 + String Obfuscator):**
   - A small subset of string literals (e.g., `NikPSQsTdpa.AEBKbvOGaNbJN`, `JAOyETuSJjW.DBCL`, `nUvfNkC.NafQYBVsuakpEr`) were moved by an obfuscator into generated string-holder classes, and three coroutine `invokeSuspend` bodies (`AIViewModel$translateJsonStructure$1.invokeSuspend`, `GenerateCaptionsFragment$execFFmpegBinaryForAudio$2.invokeSuspend`, `GenerateCaptionsFragment$observeLiveData$1.invoke`) returned `disassembly_failed` in JADX headless.
   - Impact: Core architecture, endpoints, model identifiers (`nova`, `universal`, `gpt-4o-mini`), translation prompt text, audio extraction FFmpeg flags, failover logic, and language tables were all directly recovered from intact methods; only minor helper parsing inside those three inner coroutines remains inferred rather than line-by-line decompiled.
3. **AssemblyAI Retrofit URL Annotations:**
   - `AssemblyAiService` is an abstract Retrofit interface (`ev_9fdaf385e5db77260ae7348dbed7aae9cec13cdfaa9c04ea4430b82ea3ec6eac`), and Dagger/Hilt inlined `AssemblyAiModule_ProvideAssemblyRetrofitFactory.get()` into the generated component graph. The endpoint structure (`upload`, `createTranscript`, `getTranscript`, `upload_url`, `speech_models: ["universal"]`, `language_detection_options.code_switching`) directly matches AssemblyAI's documented v2 REST API (`https://api.assemblyai.com/v2/...`), though the exact base URL string literal in the generated Dagger class was not individually dumped.

---

## 3. Clean-Room Implementation Limitations & Honest Constraints
1. **CPU Hardware Constraints (`Intel i5-8265U`, 16 GB RAM, No Discrete GPU):**
   - Local `faster-whisper` runs on CPU (`int8`). `tiny` and `base` run fast on CPU; `small` is practical for short-to-medium clips; `medium` and `large-v3-turbo` are supported in configuration but require significantly more RAM/time on CPU unless run on a GPU host.
2. **Offline vs. Cloud Translation Quality:**
   - Whisper's built-in `task="translate"` translates speech directly to English offline without external API keys, which is reliable for clear speech and MSA Arabic, but can occasionally smooth over nuanced classical/religious Arabic idioms compared to a dedicated LLM pass (`OpenAI GPT` or `Gemini 2.5 Flash`). The app exposes both modes transparently so users can choose offline privacy/zero-cost or cloud LLM fidelity.
3. **Diarization Availability:**
   - Native multi-speaker diarization works directly when using **AssemblyAI** (`speaker_labels=true`) or **Gemini** (speaker-attributed JSON output). Local `faster-whisper` alone does not include neural speaker embeddings (e.g., PyAnnote requires gated HuggingFace tokens and heavy PyTorch models), so local Whisper segments are cleanly labeled without fabricated speaker IDs.
