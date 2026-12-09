import { env, pipeline } from "@huggingface/transformers";
import { findBrowserModel, type BrowserModelSpec } from "../engine/modelCatalog";
import { NLLB_LANG_CODES, WHISPER_LANG_MAP } from "../engine/stylePresets";
import { splitIntoReadableCues } from "../engine/subtitleSync";

env.allowLocalModels = false;
env.useBrowserCache = true;
(env as unknown as { useWasmCache?: boolean }).useWasmCache = true;
// Point ONNX Runtime Web WASM explicitly to verified jsDelivr CDN (cached permanently in Cache API
// via useWasmCache for 100% offline execution while keeping Cloudflare Pages static assets < 1 MB).
if (env.backends?.onnx?.wasm) {
  const ortVer = (env.backends.onnx as unknown as { versions?: { web?: string } }).versions?.web;
  if (ortVer) {
    env.backends.onnx.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVer}/dist/`;
  }
}

interface DownloadModelRequest {
  type: "download_model";
  requestId: string;
  modelId: string;
  offlineMode: boolean;
}

interface RunJobRequest {
  type: "run_job";
  requestId: string;
  jobId: string;
  pcm: Float32Array;
  durationSec: number;
  whisperModel: string;
  translationModel: string;
  sourceLanguage: string;
  targetLanguage: string;
  offlineMode: boolean;
}

interface CancelRequest {
  type: "cancel_job";
  jobId: string;
}

type WorkerMessage = DownloadModelRequest | RunJobRequest | CancelRequest;

const cancelledJobs = new Set<string>();
const pipelineCache = new Map<string, { pipe: unknown; device: "webgpu" | "wasm" }>();

async function detectWorkerGpu(): Promise<{ webgpu: boolean; shaderF16: boolean }> {
  try {
    const navGpu = (self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features?: Set<string> } | null> } }).gpu;
    if (!navGpu) return { webgpu: false, shaderF16: false };
    const adapter = await navGpu.requestAdapter();
    if (!adapter) return { webgpu: false, shaderF16: false };
    return {
      webgpu: true,
      shaderF16: Boolean(adapter.features?.has("shader-f16")),
    };
  } catch {
    return { webgpu: false, shaderF16: false };
  }
}

async function loadPipelineWithFallback(
  task: "automatic-speech-recognition" | "translation",
  spec: BrowserModelSpec,
  offlineMode: boolean,
  onProgress: (info: { percent: number; loaded: number; total: number; file: string }) => void,
): Promise<{ pipe: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>; device: "webgpu" | "wasm" }> {
  env.allowRemoteModels = !offlineMode;

  const existing = pipelineCache.get(spec.id);
  if (existing) {
    return existing as { pipe: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>; device: "webgpu" | "wasm" };
  }

  const gpuInfo = await detectWorkerGpu();
  const fileTotals = new Map<string, { loaded: number; total: number }>();

  const progressCallback = (p: { status?: string; file?: string; loaded?: number; total?: number; progress?: number }) => {
    const file = p.file || "";
    if (file && typeof p.total === "number" && p.total > 0) {
      fileTotals.set(file, { loaded: p.loaded ?? 0, total: p.total });
    }
    let loadedSum = 0;
    let totalSum = 0;
    for (const v of fileTotals.values()) {
      loadedSum += v.loaded;
      totalSum += v.total;
    }
    const pct =
      totalSum > 0
        ? Math.min(100, Math.round((loadedSum / totalSum) * 100))
        : typeof p.progress === "number"
          ? Math.min(100, Math.round(p.progress))
          : 0;
    onProgress({ percent: pct, loaded: loadedSum, total: totalSum, file });
  };

  // Try WebGPU first only when adapter exists and model benefits from WebGPU
  const preferWebGpu = gpuInfo.webgpu && spec.kind === "asr";
  const attempts: Array<{ device: "webgpu" | "wasm"; dtype: unknown }> = [];
  if (preferWebGpu) {
    attempts.push({
      device: "webgpu",
      dtype: gpuInfo.shaderF16 ? spec.dtype_webgpu : (spec.dtype_webgpu_no_f16 ?? spec.dtype_wasm),
    });
  }
  attempts.push({ device: "wasm", dtype: spec.dtype_wasm });

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    try {
      const pipe = await (pipeline as unknown as (
        t: string,
        m: string,
        opts: Record<string, unknown>,
      ) => Promise<unknown>)(task, spec.repo_id, {
        device: attempt.device,
        dtype: attempt.dtype,
        progress_callback: progressCallback,
      });
      const entry = { pipe, device: attempt.device };
      pipelineCache.set(spec.id, entry);
      return entry as { pipe: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>; device: "webgpu" | "wasm" };
    } catch (err) {
      lastErr = err;
      if (offlineMode) {
        throw new Error(
          `Model "${spec.name}" is not cached locally yet and Strict Offline Mode is enabled. Unlock Offline Mode once to download and cache it.`,
        );
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

self.addEventListener("message", async (ev: MessageEvent<WorkerMessage>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === "cancel_job") {
    cancelledJobs.add(msg.jobId);
    return;
  }

  if (msg.type === "download_model") {
    try {
      const spec = findBrowserModel(msg.modelId);
      const task = spec.kind === "asr" ? "automatic-speech-recognition" : "translation";
      await loadPipelineWithFallback(task, spec, msg.offlineMode, (info) => {
        self.postMessage({
          type: "model_progress",
          requestId: msg.requestId,
          modelId: spec.id,
          ...info,
        });
      });
      self.postMessage({ type: "model_done", requestId: msg.requestId, modelId: spec.id });
    } catch (err) {
      self.postMessage({
        type: "model_error",
        requestId: msg.requestId,
        modelId: msg.modelId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === "run_job") {
    const { requestId, jobId, pcm, durationSec, sourceLanguage, targetLanguage, offlineMode } = msg;
    cancelledJobs.delete(jobId);

    try {
      const asrSpec = findBrowserModel(msg.whisperModel, "asr");
      const srcNorm = (sourceLanguage || "auto").toLowerCase();
      const tgtNorm = (targetLanguage || "en").toLowerCase();
      const needsTranslation = !(srcNorm === tgtNorm || (srcNorm === "auto" && tgtNorm === "none"));

      // Choose compatible translation model: Opus-MT handles Arabic -> English rapidly;
      // NLLB-200 handles all other source/target pairs and Arabic dialects.
      let mtSpec = findBrowserModel(msg.translationModel, "translation");
      const isArabicToEnglish =
        (srcNorm === "auto" || srcNorm.startsWith("ar")) && tgtNorm === "en";
      if (!isArabicToEnglish && mtSpec.short_id === "opus-mt-ar-en") {
        mtSpec = findBrowserModel("nllb-200-600m-int8", "translation");
      }

      self.postMessage({
        type: "job_stage",
        requestId,
        jobId,
        status: "downloading_model",
        progress: 6,
        stage: `Loading on-device ${asrSpec.name}…`,
      });

      const asrLoaded = await loadPipelineWithFallback("automatic-speech-recognition", asrSpec, offlineMode, (info) => {
        self.postMessage({
          type: "job_stage",
          requestId,
          jobId,
          status: "downloading_model",
          progress: Math.min(28, 6 + Math.round(info.percent * 0.22)),
          stage: `Caching ${asrSpec.short_id}: ${info.file || "weights"} (${info.percent}%)`,
        });
      });

      if (cancelledJobs.has(jobId)) {
        self.postMessage({ type: "job_cancelled", requestId, jobId });
        return;
      }

      self.postMessage({
        type: "job_stage",
        requestId,
        jobId,
        status: "transcribing",
        progress: 32,
        stage: `Transcribing speech on-device (${asrLoaded.device.toUpperCase()} · ${asrSpec.short_id})…`,
      });

      const whisperOpts: Record<string, unknown> = {
        task: "transcribe",
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
      };
      if (srcNorm !== "auto" && WHISPER_LANG_MAP[srcNorm]) {
        whisperOpts.language = WHISPER_LANG_MAP[srcNorm];
      }

      const rawAsr = (await asrLoaded.pipe(pcm, whisperOpts)) as {
        text?: string;
        chunks?: Array<{ text?: string; timestamp?: [number | null, number | null] }>;
      };

      if (cancelledJobs.has(jobId)) {
        self.postMessage({ type: "job_cancelled", requestId, jobId });
        return;
      }

      const rawChunks: Array<{ start: number; end: number; text: string }> = [];
      if (Array.isArray(rawAsr?.chunks) && rawAsr.chunks.length > 0) {
        for (const ch of rawAsr.chunks) {
          const text = (ch.text || "").trim();
          if (!text) continue;
          const s = typeof ch.timestamp?.[0] === "number" ? ch.timestamp[0] : 0;
          const e =
            typeof ch.timestamp?.[1] === "number" && ch.timestamp[1] > s
              ? ch.timestamp[1]
              : Math.min(durationSec, s + Math.max(2.5, text.length * 0.08));
          rawChunks.push({ start: s, end: e, text });
        }
      } else if (rawAsr?.text?.trim()) {
        rawChunks.push({ start: 0, end: Math.max(1.5, durationSec), text: rawAsr.text.trim() });
      }

      const cues = splitIntoReadableCues(rawChunks, 78);
      const joinedOriginal = cues.map((c) => c.text).join(" ");

      // Auto-detect script/language from transcribed text when sourceLanguage == "auto"
      let detectedLang = srcNorm === "auto" ? "en" : srcNorm;
      if (srcNorm === "auto") {
        if (/[\u0679\u0688\u0691\u06BA\u06C1\u06D2]/.test(joinedOriginal)) detectedLang = "ur";
        else if (/[\u067E\u0686\u0698\u06AF\u06CC]/.test(joinedOriginal)) detectedLang = "fa";
        else if (/[\u0600-\u06FF]/.test(joinedOriginal)) detectedLang = "ar";
        else if (/[\u0980-\u09FF]/.test(joinedOriginal)) detectedLang = "bn";
        else if (/[\u0900-\u097F]/.test(joinedOriginal)) detectedLang = "hi";
        else detectedLang = "en";
      }

      // If auto-detected a non-Arabic language while Opus-MT Ar->En was selected, upgrade to NLLB-200
      if (
        needsTranslation &&
        detectedLang !== tgtNorm &&
        !(detectedLang.startsWith("ar") && tgtNorm === "en") &&
        mtSpec.short_id === "opus-mt-ar-en"
      ) {
        mtSpec = findBrowserModel("nllb-200-600m-int8", "translation");
      }

      const translatedCues: Array<{ start: number; end: number; original: string; translated: string }> = [];

      if (needsTranslation && detectedLang !== tgtNorm && cues.length > 0) {
        // Free ASR memory before loading heavy NLLB-200 (~2.9 GB RSS) to prevent mobile/laptop OOM
        if (mtSpec.ram_mb >= 1200) {
          const asrEntry = pipelineCache.get(asrSpec.id);
          if (asrEntry) {
            try {
              await (asrEntry.pipe as { dispose?: () => Promise<void> }).dispose?.();
            } catch {
              /* ignore dispose errors */
            }
            pipelineCache.delete(asrSpec.id);
          }
        }
        self.postMessage({
          type: "job_stage",
          requestId,
          jobId,
          status: "downloading_model",
          progress: 58,
          stage: `Loading on-device translator (${mtSpec.short_id})…`,
        });

        const mtLoaded = await loadPipelineWithFallback("translation", mtSpec, offlineMode, (info) => {
          self.postMessage({
            type: "job_stage",
            requestId,
            jobId,
            status: "downloading_model",
            progress: Math.min(72, 58 + Math.round(info.percent * 0.14)),
            stage: `Caching ${mtSpec.short_id}: ${info.file || "weights"} (${info.percent}%)`,
          });
        });

        const srcNllb = NLLB_LANG_CODES[detectedLang] || NLLB_LANG_CODES[srcNorm] || "arb_Arab";
        const tgtNllb = NLLB_LANG_CODES[tgtNorm] || "eng_Latn";

        for (let i = 0; i < cues.length; i++) {
          if (cancelledJobs.has(jobId)) {
            self.postMessage({ type: "job_cancelled", requestId, jobId });
            return;
          }
          const cue = cues[i];
          const pct = Math.min(96, 74 + Math.round(((i + 1) / cues.length) * 22));
          self.postMessage({
            type: "job_stage",
            requestId,
            jobId,
            status: "translating",
            progress: pct,
            stage: `Translating caption ${i + 1}/${cues.length} on-device (${mtSpec.short_id})…`,
          });

          const mtOpts: Record<string, unknown> = { max_new_tokens: 256 };
          if (mtSpec.short_id.includes("nllb")) {
            mtOpts.src_lang = srcNllb;
            mtOpts.tgt_lang = tgtNllb;
          }
          const out = (await mtLoaded.pipe(cue.text, mtOpts)) as
            | Array<{ translation_text?: string }>
            | { translation_text?: string };
          const tr = (Array.isArray(out) ? out[0]?.translation_text : out?.translation_text) || cue.text;
          translatedCues.push({
            start: cue.start,
            end: cue.end,
            original: cue.text,
            translated: tr.trim(),
          });
        }
      } else {
        for (const cue of cues) {
          translatedCues.push({
            start: cue.start,
            end: cue.end,
            original: cue.text,
            translated: cue.text,
          });
        }
      }

      self.postMessage({
        type: "job_done",
        requestId,
        jobId,
        detectedLanguage: detectedLang,
        asrDevice: asrLoaded.device,
        translationModelUsed: mtSpec.short_id,
        cues: translatedCues,
      });
    } catch (err) {
      self.postMessage({
        type: "job_error",
        requestId,
        jobId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
});
