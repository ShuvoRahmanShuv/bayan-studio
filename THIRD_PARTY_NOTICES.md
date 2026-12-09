# Bayan Studio — Third-Party Software & AI Model Licenses

Bayan Studio builds on open-source software and publicly released open-weight AI models. All upstream licenses and attributions are respected below.

## Open-Source AI Model Weights

| Model | Upstream Creator / Repo | License | Usage Notes |
|---|---|---|---|
| **OpenAI Whisper** (`tiny`, `base`, `small`, `medium`, `large-v3-turbo`) | OpenAI / `onnx-community` / `Systran` / `mobiuslabsgmbh` | **MIT License** | Commercial and non-commercial use permitted with copyright notice. |
| **Opus-MT Arabic -> English** | University of Helsinki (`Helsinki-NLP/opus-mt-ar-en`, ONNX by `Xenova`) | **Apache-2.0 / CC-BY-4.0** | Commercial and non-commercial use permitted with attribution to Helsinki-NLP / OPUS. |
| **NLLB-200 Distilled 600M / 1.3B** | Meta AI (`facebook/nllb-200-distilled-600M`, ONNX by `Xenova`, CT2 by `JustFrederik`) | **CC-BY-NC-4.0** | **Non-commercial license.** Bayan Studio is distributed free for non-commercial community use. Commercial deployments must swap NLLB-200 for an MIT/Apache-2.0 translation model. |

## Runtime Libraries & Tools

| Component | License | Role in Bayan Studio |
|---|---|---|
| **Transformers.js (`@huggingface/transformers`)** | Apache-2.0 | On-device browser Whisper and neural translation orchestration. |
| **ONNX Runtime Web (`onnxruntime-web`)** | MIT | WebGPU & WebAssembly neural inference engine in browsers, PWA, Electron, and Android. |
| **mp4-muxer** | MIT | Pure TypeScript ISO BMFF (`.mp4`) muxing for WebCodecs H.264 + AAC export. |
| **Vite & TypeScript** | MIT / Apache-2.0 | Static SPA and ES Module Worker bundler. |
| **Electron & electron-builder** | MIT | Standalone Windows Desktop application shell and NSIS installer (`BayanStudio-Setup.exe`). |
| **Capacitor (`@capacitor/core`, `@capacitor/android`)** | MIT | Native Android application container (`BayanStudio-Android.apk` / `.aab`). |
| **FastAPI, Uvicorn, Pydantic** *(Optional Local Engine)* | MIT / BSD-3-Clause | Optional high-speed local desktop turbo backend. |
| **faster-whisper & CTranslate2** *(Optional Local Engine)* | MIT | Optional native CPU `int8` inference sidecar on desktop. |
| **FFmpeg & libass / HarfBuzz / FriBidi** *(Optional Local Engine)* | LGPL / GPL / MIT | Optional local hardware-accelerated (`h264_qsv` / `libx264`) video burn-in engine; not statically redistributed inside the web bundle. |
| **Noto Naskh Arabic, Noto Sans Bengali, IBM Plex** | SIL OFL 1.1 | Multilingual Arabic, Urdu, Bengali, and Latin UI typography. |
