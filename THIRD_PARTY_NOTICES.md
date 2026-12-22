# Third-Party Notices, AI Model Licenses & Attribution

## Scope of Bayan Studio's Original Source Code & Pending License Approval

A root `LICENSE` file is **proposed (MIT License draft) and pending explicit owner approval** — it has not yet been published as a confirmed grant. See [docs/oss/LICENSING_AUDIT.md](docs/oss/LICENSING_AUDIT.md) for the complete ownership review, scope boundaries, and open licensing decisions (including historical Git tracking of `.agents/skills/` and `edge-tts` demo narration audio).

Any future license granted by the project owner will apply **solely** to the original source code, original vector/icon brand assets, build scripts, and original documentation authored for Bayan Studio (`frontend/`, `worker/`, `backend/`, `desktop/`, `mobile/android/app/src/main/java/com/bayanstudio/app/`, `scripts/`, and original documents in `docs/`).

**Third-party libraries, fonts, runtime-downloaded AI model weights, external cloud AI services, and third-party development reference files remain governed strictly by their own upstream licenses and terms.** Applying an open-source license to Bayan Studio's original source code does **not** relicense any third-party dependency, model weight, font, or asset.

---

## 1. Optional Local AI Model Weights (Downloaded On Demand — Not Committed in Git)

Bayan Studio does **not** commit or bundle AI model weight files in this repository or in its installers. When a user opts into **Desktop Local AI Mode** (browser WebGPU/WASM via `@huggingface/transformers` or optional local Python `faster-whisper` / CTranslate2 backend), weights are downloaded directly from Hugging Face Hub under their upstream licenses:

| Model | Upstream Creator / Distribution Repos | License | Commercial & Attribution Terms |
| --- | --- | --- | --- |
| **OpenAI Whisper** (`tiny`, `base`, `small`, `medium`, `large-v3-turbo`) | OpenAI (`onnx-community/whisper-*`, `Systran/faster-whisper-*`, `mobiuslabsgmbh/faster-whisper-large-v3-turbo`) | **MIT** | Commercial and non-commercial use permitted; preserve upstream copyright and MIT notice. |
| **Opus-MT Arabic → English** | University of Helsinki (`Helsinki-NLP/opus-mt-ar-en`, ONNX conversion by `Xenova/opus-mt-ar-en`) | **Apache-2.0 / CC-BY-4.0** | Commercial and non-commercial use permitted with attribution to University of Helsinki / OPUS. |
| **NLLB-200 Distilled 600M & 1.3B** | Meta AI (`facebook/nllb-200-distilled-600M`, ONNX by `Xenova/nllb-200-distilled-600M`, CT2 int8 by `JustFrederik/nllb-200-distilled-*-ct2-int8`) | **CC-BY-NC-4.0 (Non-Commercial)** | **NOT an OSI open-source license and NOT MIT-licensed.** Restricted to non-commercial use with attribution to Meta AI. Commercial deployments **must not** use NLLB-200 weights and must substitute an MIT/Apache-2.0 model or licensed translation API. |

### Hosted Cloud AI Services (Accessed via HTTPS — Weights Not Distributed)

When users use **Cloud AI Mode** (default on web/mobile), audio chunks or subtitle text are sent over HTTPS to third-party inference APIs, each governed by its provider's terms of service and upstream model licenses:

- **Groq Cloud API** (`whisper-large-v3-turbo`, `whisper-large-v3`, `qwen/qwen3.8-27b`, `llama-3.3-70b-versatile`, `openai/gpt-oss-120b`)
- **Cloudflare Workers AI** (`@cf/openai/whisper-large-v3-turbo`, `@cf/openai/whisper`, `@cf/meta/llama-4-scout-17b-16e-instruct`, `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `@cf/mistralai/mistral-small-3.1-24b-instruct`, `@cf/meta/m2m100-1.2b`)
- **Microsoft Azure AI Speech (F0 Free Real-Time REST)** (standby/optional)
- **Google Gemini API** (`gemini-3.5-transcribe`, `gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`) — disabled by default; requires explicit opt-in consent
- **OpenRouter `:free` Models** (`openrouter/free`, `nvidia/nemotron-3.5-lightning:free`, `google/gemma-4-26b-a4b-it:free`) — text-only, disabled by default; requires explicit opt-in consent

---

## 2. JavaScript / TypeScript, Desktop & Android Dependencies

Verified from `frontend/package-lock.json`, `worker/package-lock.json`, `desktop/package-lock.json`, `mobile/package-lock.json`, and `mobile/android/app/build.gradle`:

| Component | Package / Artifact | License | Role & Distribution Notes |
| --- | --- | --- | --- |
| **Transformers.js** | `@huggingface/transformers` | Apache-2.0 | Optional in-browser WebGPU/WASM Whisper and translation orchestration (`frontend/`). |
| **ONNX Runtime Web** | `onnxruntime-web` (via Transformers.js) | MIT | Browser WASM/WebGPU inference runtime. |
| **mp4-muxer** | `mp4-muxer` | MIT | Pure TypeScript ISO BMFF (`.mp4`) muxing for local WebCodecs H.264/AAC export. |
| **Vite & TypeScript** | `vite`, `typescript` | MIT / Apache-2.0 | Build tooling and static type checking (dev-only). |
| **Cloudflare Workers Types** | `@cloudflare/workers-types` | MIT OR Apache-2.0 | TypeScript type definitions for `worker/` (dev-only; zero runtime npm dependencies in `worker/`). |
| **Electron** | `electron` (`^45.8.2`, upgraded in `v8.4.0`) | MIT (with Chromium/Node.js notices) | Windows desktop container (`desktop/`). Packaged Electron builds bundle Chromium, Node.js, and V8 components whose notices are included in Electron's `LICENSES.chromium.html`. |
| **electron-builder** | `electron-builder` | MIT | Windows NSIS installer packaging (dev-only). |
| **Capacitor 7** | `@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/cli` | MIT | Android application shell and native plugin bridge (`mobile/`). |
| **AndroidX & Media3** | `androidx.appcompat`, `androidx.coordinatorlayout`, `androidx.core:core-splashscreen`, `androidx.media3:media3-{common,transformer,effect,muxer}` (`1.5.1`), `com.google.guava` | Apache-2.0 | Native Android UI, edge-to-edge insets, and hardware-accelerated Media3 video export. |
| **Gradle Wrapper** | `mobile/android/gradle/wrapper/gradle-wrapper.jar` | Apache-2.0 | Reproducible Android Gradle build wrapper. |

> **Transitive Lockfile Note (`@img/sharp-*`):** `frontend/package-lock.json` lists optional Node.js `@img/sharp-*` packages (`LGPL-3.0-or-later` / `Apache-2.0 AND LGPL-3.0-or-later`) as transitive optional dependencies of `@huggingface/transformers`. Verified inspection of `frontend/dist/` confirms **zero** `sharp` or `libvips` binaries are bundled into the browser, PWA, Electron, or Android outputs.

---

## 3. Optional Local Python Desktop Backend (`backend/`)

The optional local Python/FFmpeg turbo backend is **not** required for Web, PWA, Android, or standalone Windows Electron operation. When installed locally via `backend/pyproject.toml` / `backend/requirements.txt`, it uses:

| Component | License | Role |
| --- | --- | --- |
| **FastAPI**, **Pydantic**, **faster-whisper**, **CTranslate2**, **onnxruntime**, **filelock**, **PyYAML** | MIT | Local HTTP API, validation, and CPU `int8` inference. |
| **Uvicorn**, **Starlette**, **httpx**, **NumPy**, **python-dotenv**, **Click**, **websockets** | BSD-3-Clause | ASGI server, HTTP client, and numerical utilities. |
| **python-multipart**, **huggingface-hub**, **tokenizers**, **aiohttp** (`Apache-2.0 AND MIT`) | Apache-2.0 | File upload parsing and Hugging Face Hub access. |
| **PyAV (`av`)** | BSD-3-Clause *(binary wheels bundle LGPL FFmpeg libraries)* | Transitive media decoding dependency of `faster-whisper`. |
| **certifi**, **tqdm** | MPL-2.0 / (`MPL-2.0 AND MIT`) | TLS root certificates and progress utilities. |
| **FFmpeg, ffprobe, libass, HarfBuzz, FriBidi** *(External System Tool)* | LGPL-2.1+ / GPL-2.0+ / MIT *(depends on user's build)* | User-installed CLI invoked strictly as an external subprocess (`shutil.which("ffmpeg")`); not statically linked or redistributed by Bayan Studio. |
| **pytest** *(Dev-only)* | MIT | Automated backend test suite. |
| **edge-tts** *(Dev/benchmark-only)* | LGPL-3.0-only AND MIT | Used only in development benchmark scripts and demonstration narration generation; not imported by `backend/app/`. |

---

## 4. Typography & Media Assets

- **Google Fonts (loaded over HTTPS via `fonts.googleapis.com` with OS system-font fallbacks when offline):**
  - `Amiri` — SIL Open Font License 1.1 (OFL-1.1)
  - `IBM Plex Mono` — SIL OFL-1.1
  - `IBM Plex Sans Arabic` — SIL OFL-1.1
  - `Instrument Sans` — SIL OFL-1.1
  - `Newsreader` — SIL OFL-1.1
  - `Noto Naskh Arabic` — SIL OFL-1.1
  - `Noto Sans Bengali` — SIL OFL-1.1
- **Brand Icons & Logos (`frontend/public/brand/`, `frontend/public/icons/`, `desktop/icon.ico`, Android `mipmap`/`drawable`):** Original Dual-Track Playhead `B` vector artwork authored for Bayan Studio.
- **Homepage Demonstration Videos (`frontend/public/media/`):** Original visual background plates and Bayan Studio `libass` burned-in subtitle demonstrations; spoken demonstration narration tracks were synthesized using Microsoft Edge neural TTS via `edge-tts` (see [docs/V51_HOMEPAGE_MEDIA_REPORT.md](docs/V51_HOMEPAGE_MEDIA_REPORT.md) and [docs/oss/LICENSING_AUDIT.md](docs/oss/LICENSING_AUDIT.md) for licensing notes).

---

## 5. Local Development Reference Skills (`.agents/skills/` — Removed from Git Tracking)

During V7.2–V8.0 UI design sessions, third-party AI design/motion reference skills recorded in `skills-lock.json` were installed under `.agents/skills/` (`329` files, `29.68 MB`) across five upstream repositories:

1. **`emilkowalski/skills`** (`13` directories, `20` files) — Upstream **MIT License** (Emil Kowalski).
2. **`dickwu/apple-design-skill`** (`.agents/skills/apple-design-hig/`, `168` files) — Tooling under **MIT License** (Copyright (c) 2026 Peilin Wu); `references/hig/` (`124` files) contained reproduced Apple Human Interface Guidelines text explicitly excluded from MIT by upstream `NOTICE.md`.
3. **`heydamir/unslop`** (`.agents/skills/unslop/`, `17` files) — **CC-BY-4.0** (Damir Sokolovsky, `@heydamir`; methodology credit preserved in `DESIGN.md`).
4. **`NiazMorshed2007/reanimate`** (`.agents/skills/reanimate/`, `19` files) — **MIT License** (Copyright (c) 2026 Niaz Morshed).
5. **`Tejashmakwana/motionmaxxing`** (`.agents/skills/motionmaxxing/`, `105` files) — Skill tooling under **Apache-2.0** (Tejas Makwana), plus vendored **GSAP 3.12.5** (`runtime/vendor/gsap.min.js`, GreenSock Standard "No Charge" License — **not an open-source license**), Three.js r186 (MIT + TinyEXR/OpenEXR BSD-3-Clause), opentype.js 1.3.4 (MIT), Inter font (SIL OFL-1.1), and unofficial third-party brand showcase media (`Cluely`, `Spotify`, `Wispr Flow`).

**Remediation Status (Second-Pass Audit, 2026-12-16):**
- Verified zero build, runtime, or code dependency (`0` overlapping source lines between Bayan Studio source files and `.agents/skills/`).
- All `329` files under `.agents/` have been **removed from Git tracking (`git rm -r --cached .agents`) and excluded via `.gitignore`** so they are no longer distributed in the current branch or future source archives.
- `skills-lock.json` contains only JSON repository/commit metadata (zero third-party code, media, or documentation text).
- Historical Git commits `e907948` and `e04d029` (and tags `v8.0.0`–`v8.2.0`) previously contained `.agents/skills/` on GitHub; see [docs/oss/LICENSING_AUDIT.md](docs/oss/LICENSING_AUDIT.md) for the historical remediation assessment.
