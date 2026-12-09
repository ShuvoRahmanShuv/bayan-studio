# AI Engine Report — Speech Recognition, Translation & Auxiliary AI Models

## 1. Summary of Recovered AI Architecture
Static DEX decompilation via REA establishes that **Captions AI (`com.pixsterstudio.captions` v3.9.3)** uses a **cloud-only, multi-provider, two-stage AI architecture**:

1. **Stage 1 — Cloud Speech-to-Text (Dual-Provider with Automatic Failover):**
   - **Primary (`SttProvider.OLD_API`):** Firebase Cloud Function `generateCaptionsSecure` invoked with `model = "nova"` (Deepgram Nova proxy).
   - **Secondary / Failover (`SttProvider.ASSEMBLY`):** Direct client-to-cloud calls to **AssemblyAI** (`AssemblyAiService`) using `speech_models = ["universal"]`, `language_detection = true`, and `language_detection_options = { code_switching: true }`.
2. **Stage 2 — Cloud LLM Translation & Text Intelligence (Separate Post-STT Pass):**
   - Translation is **not** performed end-to-end by an acoustic speech-to-text model. Instead, the app serializes timestamped transcript paragraphs into JSON and sends a structured translation prompt to Firebase Cloud Function `processContent` using remote-configurable `TagsResponse.aiTranslateModelName` (defaulting to **`gpt-4o-mini`**).
   - The same `processContent` LLM proxy powers AI keyword highlighting (`Constants.AI_CHAT_PROMPT`), context-aware subtitle emoji assignment (`Constants.AI_EMOJI_CHAT_PROMPT_4O_MINI`), and social media post suggestions (`AIViewModel.generatePostSuggestions`).
3. **Auxiliary Cloud GPU AI Services:**
   - Audio Denoise (`RunPodApiService.enqueue` / `download` / `cancelDenoise`) and Video Background Removal (`RunPodApiService.removeBgEnqueue` / `removeBgDownload`) on RunPod Serverless GPU.
   - Video Upscaling / Enhancement (`VideoEnhanceApiService.enhance` / `preview` / `downloadResult`) backed by `RealEsrganVideoEnhanceRepository`.

---

## 2. Evidence-Backed Component Breakdown

### 2.1 Primary Speech-to-Text Engine (`OLD_API` -> Deepgram `nova` via Firebase)
- **Observed Classes & Methods:**
  - `com.pixsterstudio.captions.ui.home.data.SttProvider` (`ev_ddc554a2407e37383e9943dab26a8abfb52b837916faeb3f294aa08f7da59e53`): Enum values `ASSEMBLY` and `OLD_API`.
  - `com.pixsterstudio.captions.ui.home.fragment.GenerateCaptionsFragment.x` (`ev_fa9d9a5d69ecb49635f119d26d7ec6a67d0c386fb7de70577a3fbf4f89e84282`): Sets `b0 = SttProvider.OLD_API`, encodes extracted MP3 audio to Base64 (`GenerateCaptionsFragment.S`, `ev_bb3d41b75279d00fe9866229b05d163f09d902eefd9391a41024eb9fb30009d2`), and constructs `SpeechToTextRequest(model="nova", osType="android", data=base64Audio, punctuate=this.F)`.
  - `com.pixsterstudio.captions.data.livedata.HomeLiveDataSource.callSpeechToTextApi` (`ev_48cae3a9d8cf7ac9a272a9ee454732cea1dd16d6d83bfae0009bb0d6eada1809`): Authenticates via Firebase Auth (`ensureSignedIn`) and invokes HTTPS callable `generateCaptionsSecure` (`CAPTION_GENERATION_CALLABLE`, `ev_7bbb94139b832f8680dd77018b792882f8304a19806417072fd498a7f67bce9b`) with `{ model, osType, audioData, punctuate }`.
- **Response Schema:** Deepgram-compatible `SpeechToTextResponse` (`metadata` + `results.channels[0].alternatives[0].{confidence, transcript, words[], paragraphs.paragraphs[].sentences[]}`).

### 2.2 Failover Speech-to-Text Engine (`ASSEMBLY` -> AssemblyAI `universal`)
- **Failover Trigger (`ev_2888f62ac7fa7f8030fceae48e431df9b4ff5d7dce34f00fb63de34d1c93df8c` & `ev_b3c1cc626d208b3fc4b8fe4e450be849dc4fe8ede9383af044ab9dd32efc5a13`):**
  - If Base64 encoding produces an empty string in `GenerateCaptionsFragment.x`, or if `OLD_API` throws an error in `GenerateCaptionsFragment$observeLiveData$2.invoke` while `c0 == false` and the extracted `.mp3` file exists on disk, the client automatically calls `d0(file)` -> `HomeViewModel.callSpeechToTextAssembly(file, punctuate)`.
- **Dynamic Key Provisioning (`ev_487130df6eea121a9aef687669b6beec8701468307339d48e53678a0dfa16920`, `ev_6a3718c4977c0feae9220a9f66d5b4d5dd71da9f23fe02e99d02ec207f50c92a`):**
  - No AssemblyAI key is hardcoded in the APK. `AssemblyAiKeyRemote.a` calls Firebase Cloud Function `getAssemblyAiKey`, parses `{ "apiKey": "..." }`, and caches it in `assemblyai_secure_prefs` (`Constants.PREFS_FILE_NAME`, `ev_5da91c53d200a349c2b296acd22b1347de2d81d58e3aba81835bda3610976c13`).
  - `AssemblyAiAuthInterceptor.intercept` attaches the `Authorization` header and automatically refreshes the key once on HTTP `401` or `403` (for repeatable request bodies).
- **Exact AssemblyAI Request Parameters (`ev_0c24b05a4f184ad9642dd7ac2df2a82ce31a0511dde19c62d87191b5e49754c0`, `ev_6c3bdd2694e6b001a986b8243c9daf858fb72f8d45c9ba4b69979d2c55ddc0bf`, `ev_817e27eee7c7d4427f32cbba5dfef1b558b0f6c5b1a3157f3d62ed264d86674e`):**
  1. `AssemblyAiService.upload`: Streams raw `.mp3` file (`application/octet-stream`) to receive `upload_url`.
  2. `AssemblyAiService.createTranscript`: Sends `CreateTranscriptRequest` with defaults:
     - `speech_models`: `["universal"]`
     - `language_detection`: `true`
     - `language_detection_options`: `{ "code_switching": true }`
     - `punctuate`: user toggle (`this.F`)
     - `format_text`: same boolean as `punctuate`
  3. `AssemblyAiService.getTranscript(id)`: Polls every `2,000 ms` (`0x7d0`) up to a `30-minute` (`1,800,000 ms` / `0x1b7740`) deadline until `status == "completed"` or `"error"`.
- **Schema Normalization (`DeepgramShaper.e`, `ev_70c43cdecef440146ebec0832bc58c83e800c9ec86793612aedb923628a4e5cb`):**
  - Converts AssemblyAI's millisecond word timestamps (`start / 1000.0`, `end / 1000.0`) into Deepgram-compatible `SpeechToTextResponse` objects.
  - Builds sentences dynamically using punctuation regex `f7251a`, adaptive pause threshold `clamp(percentile90(word_gaps), 0.28s, 1.2s)` (when `>= 3` words), max `28` words, or max `8.0 s` sentence span.
  - Groups sentences into paragraphs using `clamp(percentile85(sentence_gaps), 0.45s, 2.5s)`, max `8` sentences, or max `18.0 s` paragraph span.
- **Post-STT Script Normalization (`HiMrImeTransliterator.c`, `ev_309ba249483cb84e18cda7ea7d4de66eeae84d724056ec3146f927778f55a73`):**
  - If AssemblyAI returns Hindi (`hi`) or Marathi (`mr`) transcript text, `HiMrImeTransliterator` calls Google Input Tools IME over OkHttp to transliterate Latin tokens to Devanagari script while updating the `SpeechToTextResponse` JSON tree.

### 2.3 Translation Engine (`AIViewModel` + Firebase `processContent`)
- **Trigger & Model Selection (`ev_0eaa0329144a4e4a57a3acdf0aad1d0a57842dbed02e678304f98390e6f112ca`):**
  - After STT produces non-empty paragraphs, if destination language `this.E` is selected, `GenerateCaptionsFragment$observeLiveData$1$1$2` reads `TagsResponse.aiTranslateModelName` (fallback `"gpt-4o-mini"` from `Constants.AI_MODEL_NAME`, `ev_005a5c051dfa907ad6e6af79f3b4dfef3726569120f5f1ce20ea5979185c9d38`).
- **Prompt & Payload Structure (`ev_f01f28def5ecb70f3937215ddf8669935a254d1fa90780e6c5e341a2e37297ef`, `ev_63dd408fb1893b73109d03497e69100aace5a1224aaa8ba9c0c9adbac0eb4aab`):**
  - Serializes `ArrayList<Paragraph>` to JSON and instructs the LLM to translate **only** `"text"` fields inside each `"sentences"` array while preserving all timing fields (`start`, `end`), array ordering, digits, and punctuation (with an explicit exception for locale-specific or RTL punctuation).
  - Supports a special Hinglish romanization prompt branch (`isDevnagriMode`) ensuring ASCII Latin output with zero Devanagari (`U+0900–U+097F`).
  - Payload sent to `AIRepository.processContent` (`ev_62ad275f8f64f8d1c2dd7f0851f90bef5f31bb3ed48317f26306812b2e08b0f5`):
    - Callable name: `"processContent"`, timeout `300 seconds` (`0x12c`).
    - Fields: `{ type: "normal", search: <prompt>, osType: "android", appName: "<app_name>(Android)3.9.3", model: <modelName>, max_tokens: 15000 }`.

---

## 3. Implications for Our Independent Clean-Room Design
1. **Why Two-Stage STT + Dedicated Translation Wins for Arabic-to-English:**
   - Decoupling ASR from translation gives users **both** the exact original-language transcript (essential for verification, RTL reading, and correction) and an idiomatic, meaning-preserving English translation.
   - Using an LLM or high-grade NMT translator on timestamped segments preserves names, dates, religious/historical terminology, and sentence boundaries far better than single-pass acoustic translation alone—while also allowing an offline local Whisper fallback (`faster-whisper`) that works without paid API keys!
2. **Why Local + Cloud Provider Abstraction Matters:**
   - Captions AI locks users into proprietary Firebase proxies and cloud-only billing. Our independent architecture supports **offline local CPU inference (`faster-whisper` CTranslate2 int8)** out of the box alongside pluggable cloud adapters (**AssemblyAI Universal**, **OpenAI Whisper + GPT**, **Google Gemini multimodal audio**) configured cleanly through environment variables.
