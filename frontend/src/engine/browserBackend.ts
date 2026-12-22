import type {
  CaptionBackgroundStyle,
  CaptionStyle,
  ExportRecord,
  GlossaryEntry,
  HealthResponse,
  JobDetail,
  JobSummary,
  ModelStatusItem,
  OfflineSettingResponse,
  SegmentItem,
  StylePresetItem,
} from "../types";
import type { CreateJobPayload } from "../api";
import { syncProjectToAccountCloud } from "./accountClient";
import {
  CloudQuotaError,
  type CloudChunkCheckpoint,
  describeEffectiveCloudRouting,
  fetchCloudGatewayHealth,
  fetchCloudProvidersCatalog,
  formatModelDisplayName,
  getCachedCloudProvidersCatalog,
  getCloudAiRoutingPrefs,
  retranslateSegmentsCloud,
  runCloudAiPipeline,
} from "./cloudAiClient";
import { applyScholarlyGlossary } from "./glossary";
import {
  BROWSER_MODEL_CATALOG,
  buildBrowserModelStatusList,
  clearCachedModel,
  detectDeviceCapabilities,
  findBrowserModel,
  TIER_PRESET_MAP,
  type AiExecutionMode,
  type DeviceCapabilities,
  type DeviceTier,
} from "./modelCatalog";
import {
  isNativeAndroidMediaAvailable,
  nativeCancelExport,
  nativeExportSubtitledVideo,
  nativeGetDeviceMemoryInfo,
  nativeShareExport,
} from "./nativeAndroidBridge";
import {
  idbAddGlossaryEntry,
  idbDeleteExport,
  idbDeleteGlossaryEntry,
  idbDeleteJob,
  idbDeleteCustomPreset,
  idbDeleteSegment,
  idbEnsureGlossarySeeded,
  idbGetExport,
  idbGetExportBlob,
  idbGetJob,
  idbGetMediaBlob,
  idbGetSegments,
  idbGetSetting,
  idbListCustomPresets,
  idbListExports,
  idbListJobs,
  idbPutSegment,
  idbReplaceSegments,
  idbSaveCustomPreset,
  idbSaveExport,
  idbSaveJob,
  idbSaveMediaBlob,
  idbSetSetting,
  type StoredJob,
} from "./storageIdb";
import {
  BUILTIN_FONTS,
  BUILTIN_STYLE_PRESETS,
  getPresetStyle,
  isRtlLang,
  normalizeCaptionStyle,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
} from "./stylePresets";
import {
  buildSubtitleFileContent,
  computeCps,
  mergePreservingManualEdits,
  preserveOrRescaleWordTimings,
  projectWordTimings,
} from "./subtitleSync";

let workerInstance: Worker | null = null;
const mediaObjectUrls = new Map<string, string>();
const exportObjectUrls = new Map<string, string>();
const cancelledExports = new Set<string>();
const cancelledCloudJobs = new Set<string>();
const modelDownloadProgress = new Map<
  string,
  {
    state: ModelStatusItem["state"];
    percent: number;
    downloaded_bytes: number;
    total_bytes: number;
    current_file: string;
    error: string | null;
  }
>();

let cachedDeviceCaps: DeviceCapabilities | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatFriendlyAiError(raw: string): string {
  const lower = (raw || "").toLowerCase();
  if (lower.includes("strict offline")) {
    return raw;
  }
  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("load failed")) {
    return "Could not download AI model weights. Check your internet connection and click Retry, or switch to a cached model in AI Models.";
  }
  if (lower.includes("out of memory") || lower.includes("oom") || lower.includes("allocation failed") || lower.includes("bad_alloc")) {
    return "Your device ran low on browser memory for this model size. Switch to Lightweight Mode (~154 MB) in Advanced AI Models and retry.";
  }
  if (lower.includes("unable to decode audio") || lower.includes("decodeaudiodata")) {
    return "This file's audio track could not be decoded by your browser. Try an MP4 (H.264/AAC), WebM, WAV, or MP3 file.";
  }
  return raw || "An unexpected on-device AI error occurred. Click Re-generate AI to retry.";
}

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL("../workers/aiWorker.ts", import.meta.url), { type: "module" });
  }
  return workerInstance;
}

async function getDeviceCaps(): Promise<DeviceCapabilities> {
  if (!cachedDeviceCaps) {
    cachedDeviceCaps = await detectDeviceCapabilities();
  }
  return cachedDeviceCaps;
}

export async function getDeviceTier(): Promise<DeviceTier> {
  const caps = await getDeviceCaps();
  return idbGetSetting<DeviceTier>("device_tier", caps.recommendedTier);
}

export async function setDeviceTier(tier: DeviceTier): Promise<DeviceTier> {
  await idbSetSetting("device_tier", tier);
  return tier;
}

export async function getAiExecutionMode(): Promise<AiExecutionMode> {
  const caps = await getDeviceCaps();
  const offlineMode = await idbGetSetting<boolean>("offline_mode", false);
  if (offlineMode) return "local_ai";
  const saved = await idbGetSetting<AiExecutionMode | null>("ai_execution_mode", null);
  if (saved === "cloud_ai" || saved === "local_ai") {
    // Protect 3 GB–6 GB mobile devices from accidental local ONNX OOM unless user explicitly opted in
    return saved;
  }
  return caps.recommendedAiMode;
}

export async function setAiExecutionMode(mode: AiExecutionMode): Promise<AiExecutionMode> {
  await idbSetSetting("ai_execution_mode", mode);
  if (mode === "cloud_ai") {
    // Immediately free any resident desktop ONNX worker when switching to lightweight Cloud AI
    if (workerInstance) {
      workerInstance.terminate();
      workerInstance = null;
    }
  }
  return mode;
}

export async function getDeviceCapabilitiesSnapshot(): Promise<DeviceCapabilities> {
  return getDeviceCaps();
}

function trackMediaObjectUrl(jobId: string, url: string): void {
  mediaObjectUrls.set(jobId, url);
  // Keep at most 2 active Blob ObjectURLs in RAM to avoid WebView memory creep across projects
  if (mediaObjectUrls.size > 2) {
    const oldestKey = mediaObjectUrls.keys().next().value;
    if (oldestKey && oldestKey !== jobId) {
      const oldUrl = mediaObjectUrls.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      mediaObjectUrls.delete(oldestKey);
    }
  }
}

/**
 * Decode an uploaded audio/video File into 16 kHz mono Float32Array PCM (Desktop Local AI only).
 * Avoids arrBuf.slice(0) double-allocation to cut peak RAM in half.
 */
async function extract16kMonoPcm(file: Blob): Promise<{ pcm: Float32Array; durationSec: number }> {
  const arrBuf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 16000 });
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrBuf);
  } finally {
    await ctx.close();
  }
  const targetSr = 16000;
  const length = Math.max(1, Math.ceil(decoded.duration * targetSr));
  const offline = new OfflineAudioContext(1, length, targetSr);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const pcm = new Float32Array(rendered.getChannelData(0));
  return { pcm, durationSec: decoded.duration };
}

async function probeMediaMetadata(
  file: Blob,
  kind: "video" | "audio",
): Promise<{ durationSec: number | null; width: number | null; height: number | null }> {
  if (kind !== "video") return { durationSec: null, width: null, height: null };
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => {
        resolve({
          durationSec: Number.isFinite(v.duration) ? v.duration : null,
          width: v.videoWidth || null,
          height: v.videoHeight || null,
        });
      };
      v.onerror = () => resolve({ durationSec: null, width: null, height: null });
      v.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function browserFetchHealth(): Promise<HealthResponse> {
  const caps = await getDeviceCaps();
  const offlineMode = await idbGetSetting<boolean>("offline_mode", false);
  const aiMode = await getAiExecutionMode();
  const tier = await getDeviceTier();
  const tierDefaults = TIER_PRESET_MAP[tier];
  const models = await buildBrowserModelStatusList(modelDownloadProgress);
  const customPresets = await idbListCustomPresets();
  await idbEnsureGlossarySeeded();

  const nativeAndroid = isNativeAndroidMediaAvailable();
  const [cloudHealth, cloudProviders] = offlineMode
    ? [{ status: "unreachable" as const }, null]
    : await Promise.all([fetchCloudGatewayHealth(), fetchCloudProvidersCatalog()]);

  return {
    status: "ok",
    offline_mode: offlineMode,
    cloud_extensions_enabled: true,
    ai_mode: aiMode,
    cloud_gateway_status: cloudHealth.status,
    cloud_user_status:
      cloudHealth.status === "unreachable"
        ? "temporary_provider_unavailable"
        : cloudHealth.user_status || (cloudHealth.status === "quota_exhausted" ? "daily_free_capacity_exhausted" : "cloud_ai_ready"),
    cloud_user_message: cloudHealth.user_message,
    cloud_database_connected: Boolean(cloudHealth.infrastructure?.database?.includes("D1")),
    cloud_quota_pct: cloudHealth.quota?.daily_pct_used,
    cloud_resets_at_utc: cloudHealth.quota?.resets_at_utc,
    cloud_providers: cloudProviders,
    native_android_media: nativeAndroid,
    models_dir:
      aiMode === "cloud_ai"
        ? "Zero-RAM Cloud AI Gateway (Cloudflare Workers AI · Zero Data Retention)"
        : "Browser Cache API (transformers-cache · IndexedDB)",
    default_export_dir: nativeAndroid
      ? "Movies/BayanStudio (Native Android Hardware Media3 Export)"
      : "Device Downloads Folder (On-Device Export)",
    ffmpeg_available: true,
    ffprobe_available: true,
    available_encoders: {
      native_android_media3: nativeAndroid,
      webcodecs_h264: caps.hasWebCodecs,
      webgpu: caps.hasWebGpu,
      wasm_simd: true,
      mediarecorder_fallback: typeof MediaRecorder !== "undefined",
    },
    max_upload_mb: nativeAndroid ? 2048 : caps.isLowRamDevice ? 160 : 1024,
    default_whisper_model: aiMode === "cloud_ai" ? "whisper-large-v3-turbo (Cloud)" : tierDefaults.whisperShort,
    default_translation_model: aiMode === "cloud_ai" ? "llama-4-scout (Cloud)" : tierDefaults.translationShort,
    asr_providers: [
      {
        id: "cloud_whisper",
        name: "Bayan Cloud AI (Whisper Large v3 Turbo · 0 MB Device RAM)",
        kind: "asr",
        offline: false,
        configured: cloudHealth.status !== "unreachable",
        supports_diarization: false,
        note: "Mobile-first free Cloud AI via Cloudflare Workers AI (Zero Data Retention; audio-only chunks, never used for training).",
      },
      {
        id: "local_whisper",
        name: caps.hasWebGpu ? "Desktop Local Whisper (WebGPU + WASM)" : "Desktop Local Whisper (WASM CPU)",
        kind: "asr",
        offline: true,
        configured: true,
        supports_diarization: false,
        note: "Optional offline desktop mode via Transformers.js ONNX (recommended for >=8 GB RAM laptops/PCs).",
      },
    ],
    translation_providers: [
      {
        id: "cloud_contextual",
        name: "Bayan Cloud Contextual AI (Dialect & Scholarly Glossary)",
        kind: "translation",
        offline: false,
        configured: cloudHealth.status !== "unreachable",
        supports_diarization: false,
        note: "Translates Arabic (MSA, Egyptian, Gulf, Levantine, Maghrebi), Urdu, Persian, Bengali, and Turkish with timestamp lock.",
      },
      {
        id: "local_nllb",
        name: "Desktop Local Neural Translation (Opus-MT / NLLB-200)",
        kind: "translation",
        offline: true,
        configured: true,
        supports_diarization: false,
        note: "Optional offline desktop translation weights (not recommended on <=6 GB Android phones).",
      },
    ],
    languages: SOURCE_LANGUAGES,
    target_languages: TARGET_LANGUAGES,
    whisper_models: BROWSER_MODEL_CATALOG.filter((m) => m.kind === "asr").map((m) => ({
      id: m.short_id,
      label: m.name,
      size_hint: `~${m.size_mb} MB`,
    })),
    translation_models: BROWSER_MODEL_CATALOG.filter((m) => m.kind === "translation").map((m) => ({
      id: m.short_id,
      label: m.name,
      size_hint: `~${m.size_mb} MB`,
    })),
    fonts: BUILTIN_FONTS,
    presets: [...BUILTIN_STYLE_PRESETS, ...customPresets],
    models,
  };
}

export async function browserSetOfflineMode(offlineMode: boolean): Promise<OfflineSettingResponse> {
  await idbSetSetting("offline_mode", offlineMode);
  return {
    offline_mode: offlineMode,
    privacy_notice: offlineMode
      ? "Strict Offline Lock active: zero outbound requests permitted. Cached local desktop models and app shell run 100% offline."
      : "Online mode active: original video files and MP4 rendering stay local on your device. Cloud AI sends only compact extracted audio chunks (<=60 s) under disclosed provider policies; Desktop Local Mode fetches cached ONNX weights once.",
  };
}

export async function browserFetchModels(): Promise<ModelStatusItem[]> {
  return buildBrowserModelStatusList(modelDownloadProgress);
}

export async function browserStartModelDownload(modelId: string): Promise<ModelStatusItem> {
  const offlineMode = await idbGetSetting<boolean>("offline_mode", false);
  const spec = findBrowserModel(modelId);
  if (offlineMode) {
    throw new Error("Strict Offline Mode is active. Unlock Offline Mode temporarily to download models.");
  }

  modelDownloadProgress.set(spec.id, {
    state: "downloading",
    percent: 1,
    downloaded_bytes: 0,
    total_bytes: spec.size_mb * 1024 * 1024,
    current_file: "Connecting to Hugging Face Hub…",
    error: null,
  });

  const worker = getWorker();
  const reqId = makeId("dl");

  const onMsg = (ev: MessageEvent) => {
    const d = ev.data;
    if (!d || d.requestId !== reqId) return;
    if (d.type === "model_progress") {
      modelDownloadProgress.set(spec.id, {
        state: "downloading",
        percent: d.percent ?? 0,
        downloaded_bytes: d.loaded ?? 0,
        total_bytes: d.total || spec.size_mb * 1024 * 1024,
        current_file: d.file || "",
        error: null,
      });
    } else if (d.type === "model_done") {
      modelDownloadProgress.delete(spec.id);
      worker.removeEventListener("message", onMsg);
    } else if (d.type === "model_error") {
      modelDownloadProgress.set(spec.id, {
        state: "error",
        percent: 0,
        downloaded_bytes: 0,
        total_bytes: spec.size_mb * 1024 * 1024,
        current_file: "",
        error: d.error || "Download failed",
      });
      worker.removeEventListener("message", onMsg);
    }
  };
  worker.addEventListener("message", onMsg);
  worker.postMessage({ type: "download_model", requestId: reqId, modelId: spec.id, offlineMode: false });

  const list = await buildBrowserModelStatusList(modelDownloadProgress);
  return list.find((m) => m.id === spec.id)!;
}

export async function browserVerifyModel(modelId: string): Promise<ModelStatusItem> {
  const spec = findBrowserModel(modelId);
  const list = await buildBrowserModelStatusList(modelDownloadProgress);
  return list.find((m) => m.id === spec.id)!;
}

export async function browserCancelModelDownload(modelId: string): Promise<void> {
  const spec = findBrowserModel(modelId);
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  modelDownloadProgress.delete(spec.id);
  await clearCachedModel(spec.repo_id);
}

export async function browserDeleteModel(modelId: string): Promise<void> {
  const spec = findBrowserModel(modelId);
  await clearCachedModel(spec.repo_id);
  modelDownloadProgress.delete(spec.id);
}

export async function browserFetchPresets(): Promise<StylePresetItem[]> {
  const custom = await idbListCustomPresets();
  return [...BUILTIN_STYLE_PRESETS, ...custom];
}

export async function browserCreatePreset(body: {
  name: string;
  category: string;
  description: string;
  style: CaptionStyle;
}): Promise<StylePresetItem> {
  const id = makeId("preset");
  const item: StylePresetItem = {
    id,
    name: body.name.trim() || "Custom Style",
    category: body.category || "Custom",
    description: body.description || "Saved on-device custom preset",
    builtin: false,
    style: { ...body.style, preset_id: id },
  };
  return idbSaveCustomPreset(item);
}

export async function browserDeletePreset(presetId: string): Promise<void> {
  await idbDeleteCustomPreset(presetId);
}

export async function browserFetchGlossary(): Promise<GlossaryEntry[]> {
  return idbEnsureGlossarySeeded();
}

export async function browserAddGlossaryEntry(body: {
  source_term: string;
  target_term: string;
  source_lang: string;
  target_lang: string;
  aliases: string;
}): Promise<GlossaryEntry> {
  return idbAddGlossaryEntry(body);
}

export async function browserDeleteGlossaryEntry(id: number): Promise<void> {
  await idbDeleteGlossaryEntry(id);
}

export async function browserListJobs(query?: string): Promise<JobSummary[]> {
  const jobs = await idbListJobs();
  if (!query?.trim()) return jobs;
  const q = query.trim().toLowerCase();
  return jobs.filter((j) => j.filename.toLowerCase().includes(q) || (j.detected_language || "").toLowerCase().includes(q));
}

export async function browserFetchJob(jobId: string): Promise<JobDetail> {
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found in local device storage.");
  const segments = await idbGetSegments(jobId);
  const exportsList = await idbListExports(jobId);

  let mediaUrl = job.native_preview_url || mediaObjectUrls.get(jobId) || "";
  if (!mediaUrl && !job.native_uri) {
    const mediaRec = await idbGetMediaBlob(jobId);
    if (mediaRec?.blob) {
      mediaUrl = URL.createObjectURL(mediaRec.blob);
      trackMediaObjectUrl(jobId, mediaUrl);
    }
  }

  // Ensure each completed export has a live Blob download URL
  for (const exp of exportsList) {
    if (exp.status === "completed") {
      let url = exportObjectUrls.get(exp.id);
      if (!url) {
        const b = await idbGetExportBlob(exp.id);
        if (b?.blob) {
          url = URL.createObjectURL(b.blob);
          exportObjectUrls.set(exp.id, url);
        }
      }
      if (url) exp.download_url = url;
    }
  }

  return {
    ...job,
    style: normalizeCaptionStyle(job.style),
    media_url: mediaUrl,
    segments,
    exports: exportsList,
  };
}

const ACTIVE_BROWSER_JOB_STATES = new Set([
  "validating",
  "preparing",
  "queued",
  "downloading_model",
  "extracting",
  "uploading",
  "transcribing",
  "translating",
  "validating_translation",
]);
const ACTIVE_BROWSER_EXPORT_STATES = new Set([
  "queued",
  "preparing",
  "rendering",
  "encoding",
  "muxing",
  "finalizing",
]);
const runningBrowserJobIds = new Set<string>();
const runningBrowserExportJobIds = new Set<string>();

function ckptKey(jobId: string): string {
  return `cloud_ckpt_v84:${jobId}`;
}

/**
 * Recovers orphaned in-progress jobs/exports left behind by a browser reload or mobile background suspension
 * so nothing remains permanently stuck in "transcribing" or "rendering".
 */
export async function browserRecoverInterruptedWork(): Promise<void> {
  try {
    const jobs = await idbListJobs();
    for (const j of jobs) {
      if (ACTIVE_BROWSER_JOB_STATES.has(j.status) && !runningBrowserJobIds.has(j.id)) {
        const savedCkpt = await idbGetSetting<CloudChunkCheckpoint[]>(ckptKey(j.id), []);
        j.status = "failed";
        j.stage_message = savedCkpt.length
          ? `Interrupted after ${savedCkpt.length} chunk(s) — tap Retry to resume from checkpoint`
          : "Interrupted by page reload or mobile sleep — tap Retry to continue";
        j.error_message = savedCkpt.length
          ? `Session interrupted while processing. ${savedCkpt.length} completed chunk(s) were preserved; tapping Re-generate AI resumes without repeating completed chunks.`
          : "Session interrupted before completion. Tap Re-generate AI to retry safely.";
        j.updated_at = nowIso();
        await idbSaveJob(j);
      }
    }
    const exportsList = await idbListExports();
    for (const exp of exportsList) {
      if (ACTIVE_BROWSER_EXPORT_STATES.has(exp.status) && !runningBrowserExportJobIds.has(exp.job_id)) {
        exp.status = "failed";
        exp.stage_message = "Export interrupted by refresh — tap Retry Render";
        exp.error_message = "Browser tab closed or suspended during MP4 export. Captions are preserved; tap Retry Render to export again.";
        exp.updated_at = nowIso();
        await idbSaveExport(exp);
      }
    }
  } catch {
    /* non-fatal startup recovery */
  }
}

async function runCloudJobPipeline(job: StoredJob, file: Blob | null): Promise<void> {
  cancelledCloudJobs.delete(job.id);
  runningBrowserJobIds.add(job.id);
  let writeChain: Promise<StoredJob> = Promise.resolve(job);
  const updateJob = (patch: Partial<StoredJob>): Promise<StoredJob> => {
    const run = async () => {
      const latest = (await idbGetJob(job.id)) ?? job;
      const updated: StoredJob = { ...latest, ...patch, updated_at: nowIso() };
      await idbSaveJob(updated);
      return updated;
    };
    writeChain = writeChain.then(run, run);
    return writeChain;
  };

  try {
    await updateJob({ status: "preparing", progress: 3, stage_message: "Validating media & preparing audio pipeline…" });
    const customGlossary = await idbEnsureGlossarySeeded();
    const routingPrefs = getCloudAiRoutingPrefs();
    const providersCatalog = getCachedCloudProvidersCatalog() || (await fetchCloudProvidersCatalog());
    const savedCheckpoints = await idbGetSetting<CloudChunkCheckpoint[]>(ckptKey(job.id), []);
    const liveCkpts = [...savedCheckpoints];

    const result = await runCloudAiPipeline({
      jobId: job.id,
      file,
      nativeUri: job.native_uri ?? null,
      filename: job.filename,
      mediaKind: job.media_kind,
      knownDurationSec: job.duration_sec,
      sourceLanguage: job.source_language,
      targetLanguage: job.target_language,
      glossary: customGlossary,
      routingPrefs,
      providersCatalog,
      savedCheckpoints: liveCkpts,
      onChunkCompleted: async (ck) => {
        const idx = liveCkpts.findIndex((x) => x.chunkIndex === ck.chunkIndex);
        if (idx >= 0) liveCkpts[idx] = ck;
        else liveCkpts.push(ck);
        await idbSetSetting(ckptKey(job.id), liveCkpts).catch(() => undefined);
      },
      onProgress: (status, pct, stageMsg) => {
        void updateJob({
          status: status as StoredJob["status"],
          progress: pct,
          stage_message: stageMsg,
          error_message: null,
        });
      },
      isCancelled: () => cancelledCloudJobs.has(job.id),
    });

    if (cancelledCloudJobs.has(job.id)) {
      await updateJob({ status: "cancelled", stage_message: "Cancelled by user" });
      return;
    }

    const detected = result.detectedLanguage || job.source_language || "ar";
    const needsTranslation =
      job.target_language !== "none" && detected.slice(0, 2) !== job.target_language.slice(0, 2);

    const segInputs: Omit<SegmentItem, "id">[] = result.cues.map((c, idx) => {
      const hasValidTrans = !needsTranslation || Boolean((c.translated_text || "").trim());
      const polished = hasValidTrans
        ? applyScholarlyGlossary(
            c.original_text,
            c.translated_text,
            detected,
            job.target_language,
            customGlossary,
          )
        : "";
      const cps = computeCps(polished || c.original_text, c.start_sec, c.end_sec);
      const words =
        Array.isArray(c.words) && c.words.length > 0
          ? c.words
          : projectWordTimings(c.start_sec, c.end_sec, c.original_text);
      return {
        job_id: job.id,
        seq: idx + 1,
        start_sec: c.start_sec,
        end_sec: c.end_sec,
        speaker: null,
        original_text: c.original_text,
        english_text: polished,
        confidence: null,
        cps,
        uncertain: !hasValidTrans || cps > 24,
        uncertainty_reason: !hasValidTrans
          ? "Missing translation — use Retry Missing Translations (ASR preserved)"
          : cps > 24
            ? `Fast reading speed (${cps} CPS) — consider splitting caption`
            : null,
        edited: false,
        words,
      };
    });

    const existingSegs = await idbGetSegments(job.id);
    const mergedSegInputs = mergePreservingManualEdits(existingSegs, segInputs);
    const savedSegs = await idbReplaceSegments(job.id, mergedSegInputs);
    const missingSegIds = needsTranslation
      ? savedSegs.filter((s) => !s.english_text.trim()).map((s) => s.id)
      : [];
    const isComplete = missingSegIds.length === 0 && !result.partialTranslation;

    if (isComplete) {
      await idbSetSetting(ckptKey(job.id), []).catch(() => undefined);
    }

    const actualAsrLabel = formatModelDisplayName(result.provider, result.asrModel);
    const actualMtLabel =
      result.translationProvider && result.translationProvider !== "passthrough"
        ? formatModelDisplayName(result.translationProvider, result.translationModel)
        : null;
    const providerSummary = actualMtLabel ? `${actualAsrLabel} → ${actualMtLabel}` : actualAsrLabel;
    await updateJob({
      status: isComplete ? "completed" : "partial_translation",
      progress: isComplete ? 100 : 92,
      duration_sec: job.duration_sec ?? (result.durationSec || null),
      detected_language: detected,
      detected_language_probability: 0.96,
      is_rtl: isRtlLang(detected),
      target_is_rtl: isRtlLang(job.target_language),
      asr_provider: result.provider,
      whisper_model: result.asrModel,
      translation_provider: result.translationProvider || "passthrough",
      translation_model: result.translationModel || "passthrough",
      route_reason: result.routeReason || null,
      translation_route_reason: result.translationRouteReason || null,
      fallback_used: result.fallbackUsed,
      fallback_events: result.fallbackEvents,
      diagnostic_id: result.diagnosticId,
      missing_translation_ids: missingSegIds,
      translation_coverage: {
        total: savedSegs.length,
        translated: savedSegs.length - missingSegIds.length,
        missing: missingSegIds.length,
        complete: isComplete,
      },
      speech_coverage: result.speechCoverage
        ? {
            coverage_pct: result.speechCoverage.coveragePct,
            missing_gaps_detected: result.speechCoverage.missingGapsInitial,
            recovered_gaps: result.speechCoverage.recoveredGaps,
            unresolved_gaps: result.speechCoverage.unresolvedGaps.length,
          }
        : null,
      chunk_count: result.chunkCount,
      segment_count: savedSegs.length,
      uncertain_count: savedSegs.filter((s) => s.uncertain).length,
      stage_message: isComplete
        ? result.fallbackUsed
          ? `Completed (Failover) via ${providerSummary} · ${savedSegs.length} timed captions`
          : `Completed via ${providerSummary} · ${savedSegs.length} timed captions`
        : `Transcript saved (${savedSegs.length - missingSegIds.length}/${savedSegs.length} translated · ${missingSegIds.length} missing — tap Retry Missing)`,
      error_message: isComplete
        ? null
        : `${missingSegIds.length} caption(s) still need translation (${result.translationError || "temporary provider drop"}). Your ASR transcription is saved — tap Retry Missing Translations to finish without repeating ASR.`,
    });
    // Opt-in account subtitle-metadata sync ONLY when signed in & Cloud Sync explicitly enabled by user (server-enforced; videos stay 100% local)
    void syncProjectToAccountCloud({
      projectId: job.id,
      title: job.filename,
      sourceLanguage: detected,
      targetLanguage: job.target_language,
      durationSec: job.duration_sec ?? (result.durationSec || 0),
      asrProvider: result.provider,
      translationProvider: result.translationProvider || "passthrough",
      style: job.style,
      segments: savedSegs,
    });
  } catch (err) {
    if (cancelledCloudJobs.has(job.id)) {
      await updateJob({ status: "cancelled", stage_message: "Cancelled by user", error_message: null });
      return;
    }
    if (err instanceof CloudQuotaError) {
      const caps = await getDeviceCaps();
      const desktopHint = !caps.isLowRamDevice
        ? " Switch to Desktop Local Mode or add a personal session key in Settings."
        : " You can also add an optional personal API key for this session in Settings.";
      const resetNote = err.resetsAtUtc ? ` Resets at ${err.resetsAtUtc.replace("T", " ").slice(0, 16)} UTC.` : "";
      await updateJob({
        status: "failed",
        stage_message: "Daily free capacity exhausted · Retry later",
        error_message: `${err.message}${resetNote}${desktopHint} Zero charges apply — no paid fallback exists.`,
      });
      return;
    }
    const rawMsg = err instanceof Error ? err.message : String(err);
    await updateJob({
      status: "failed",
      stage_message: "Cloud AI processing failed",
      error_message: `${rawMsg} (Tap Re-generate AI to resume cleanly from any completed chunks without wasting quota.)`,
    });
  } finally {
    runningBrowserJobIds.delete(job.id);
  }
}

async function runOnDevicePipeline(job: StoredJob, file: Blob): Promise<void> {
  let writeChain: Promise<StoredJob> = Promise.resolve(job);
  const updateJob = (patch: Partial<StoredJob>): Promise<StoredJob> => {
    const run = async () => {
      const latest = (await idbGetJob(job.id)) ?? job;
      const updated: StoredJob = { ...latest, ...patch, updated_at: nowIso() };
      await idbSaveJob(updated);
      return updated;
    };
    writeChain = writeChain.then(run, run);
    return writeChain;
  };

  try {
    await updateJob({
      status: "extracting",
      progress: 4,
      stage_message: "Extracting 16 kHz mono audio on-device…",
      error_message: null,
    });

    const { pcm, durationSec } = await extract16kMonoPcm(file);
    await updateJob({
      duration_sec: job.duration_sec ?? durationSec,
      progress: 8,
      stage_message: "Audio extracted locally. Starting on-device AI worker…",
    });

    const offlineMode = await idbGetSetting<boolean>("offline_mode", false);
    const worker = getWorker();
    const reqId = makeId("run");

    await new Promise<void>((resolve, reject) => {
      let jobFinished = false;
      const onMsg = async (ev: MessageEvent) => {
        const d = ev.data;
        if (!d || d.requestId !== reqId) return;

        if (d.type === "job_stage") {
          if (jobFinished) return;
          await updateJob({
            status: d.status,
            progress: d.progress,
            stage_message: d.stage,
          });
        } else if (d.type === "job_cancelled") {
          jobFinished = true;
          worker.removeEventListener("message", onMsg);
          await updateJob({
            status: "cancelled",
            stage_message: "Cancelled by user",
          });
          resolve();
        } else if (d.type === "job_error") {
          jobFinished = true;
          worker.removeEventListener("message", onMsg);
          const friendly = formatFriendlyAiError(d.error || "Unknown AI worker error");
          await updateJob({
            status: "failed",
            stage_message: "On-device processing failed",
            error_message: friendly,
          });
          reject(new Error(friendly));
        } else if (d.type === "job_done") {
          jobFinished = true;
          worker.removeEventListener("message", onMsg);
          try {
            const customGlossary = await idbEnsureGlossarySeeded();
            const detected = d.detectedLanguage || job.source_language || "ar";
            const rawCues = d.cues as Array<{ start: number; end: number; original: string; translated: string }>;

            const segInputs: Omit<SegmentItem, "id">[] = rawCues.map((c, idx) => {
              const polished = applyScholarlyGlossary(
                c.original,
                c.translated,
                detected,
                job.target_language,
                customGlossary,
              );
              const cps = computeCps(polished || c.original, c.start, c.end);
              return {
                job_id: job.id,
                seq: idx + 1,
                start_sec: c.start,
                end_sec: c.end,
                speaker: null,
                original_text: c.original,
                english_text: polished,
                confidence: null,
                cps,
                uncertain: cps > 24,
                uncertainty_reason: cps > 24 ? `Fast reading speed (${cps} CPS) — consider splitting caption` : null,
                edited: false,
                words: projectWordTimings(c.start, c.end, c.original),
              };
            });

            const existingSegs = await idbGetSegments(job.id);
    const mergedSegInputs = mergePreservingManualEdits(existingSegs, segInputs);
    const savedSegs = await idbReplaceSegments(job.id, mergedSegInputs);
            await updateJob({
              status: "completed",
              progress: 100,
              detected_language: detected,
              detected_language_probability: 0.95,
              is_rtl: isRtlLang(detected),
              target_is_rtl: isRtlLang(job.target_language),
              translation_model: d.translationModelUsed || job.translation_model,
              chunk_count: Math.max(1, Math.ceil((durationSec || 1) / 30)),
              segment_count: savedSegs.length,
              uncertain_count: savedSegs.filter((s) => s.uncertain).length,
              stage_message: `Completed on-device (${(d.asrDevice || "wasm").toUpperCase()}) · ${savedSegs.length} captions`,
              error_message: null,
            });
            resolve();
          } catch (saveErr) {
            reject(saveErr);
          }
        }
      };

      worker.addEventListener("message", onMsg);
      worker.postMessage(
        {
          type: "run_job",
          requestId: reqId,
          jobId: job.id,
          pcm,
          durationSec,
          whisperModel: job.whisper_model,
          translationModel: job.translation_model,
          sourceLanguage: job.source_language,
          targetLanguage: job.target_language,
          offlineMode,
        },
        [pcm.buffer],
      );
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    await updateJob({
      status: "failed",
      stage_message: "On-device AI failed",
      error_message: formatFriendlyAiError(rawMsg),
    });
  }
}

export async function browserCreateJob(payload: CreateJobPayload): Promise<JobSummary> {
  const id = makeId("job");
  const nativeMedia = payload.nativeMedia ?? null;
  const filename = nativeMedia?.filename || payload.file?.name || "video.mp4";
  const mime = nativeMedia?.mimeType || payload.file?.type || "";
  const fileSize = nativeMedia?.sizeBytes ?? payload.file?.size ?? 0;

  const isVideo =
    mime.startsWith("video/") ||
    /\.(mp4|mov|webm|mkv|m4v|avi)$/i.test(filename);
  const mediaKind: "video" | "audio" = isVideo ? "video" : "audio";

  const meta = nativeMedia
    ? {
        durationSec: nativeMedia.durationSec || null,
        width: nativeMedia.width || null,
        height: nativeMedia.height || null,
      }
    : payload.file
      ? await probeMediaMetadata(payload.file, mediaKind)
      : { durationSec: null, width: null, height: null };

  const presetStyle = getPresetStyle(payload.presetId || "youtube_clean");
  if (payload.captionMode === "translated" || payload.captionMode === "original" || payload.captionMode === "bilingual") {
    presetStyle.caption_mode = payload.captionMode;
  }

  const aiMode = await getAiExecutionMode();
  const useCloud = aiMode === "cloud_ai" || Boolean(nativeMedia);
  const routingPrefs = getCloudAiRoutingPrefs();
  const targetLangCode = (payload.targetLanguage || "en").trim().toLowerCase().split("-")[0];
  const plannedRoute = describeEffectiveCloudRouting(routingPrefs, getCachedCloudProvidersCatalog(), targetLangCode);

  const now = nowIso();
  const job: StoredJob = {
    id,
    filename,
    media_kind: mediaKind,
    file_size_bytes: fileSize,
    duration_sec: meta.durationSec,
    video_width: meta.width,
    video_height: meta.height,
    video_fps: 30,
    status: "queued",
    stage_message: useCloud
      ? `Queued · Transcribing with ${plannedRoute.asrLabel} → Translating with ${plannedRoute.mtLabel}…`
      : "Saved locally in browser storage. Preparing audio…",
    progress: 1,
    asr_provider: useCloud ? plannedRoute.asrProviderId : "local_whisper",
    translation_provider: useCloud ? plannedRoute.mtProviderId : "local_nllb",
    translation_model: useCloud ? (routingPrefs.mtModel !== "auto" ? routingPrefs.mtModel : plannedRoute.mtLabel) : (payload.translationModel || "opus-mt-ar-en"),
    whisper_model: useCloud ? (routingPrefs.asrModel !== "auto" ? routingPrefs.asrModel : plannedRoute.asrLabel) : (payload.whisperModel || "small"),
    route_reason: null,
    translation_route_reason: null,
    fallback_used: false,
    source_language: payload.sourceLanguage || "auto",
    target_language: payload.targetLanguage || "en",
    detected_language: null,
    detected_language_probability: null,
    is_rtl: isRtlLang(payload.sourceLanguage),
    target_is_rtl: isRtlLang(payload.targetLanguage),
    enable_diarization: payload.enableDiarization,
    chunk_count: 1,
    segment_count: 0,
    uncertain_count: 0,
    export_count: 0,
    error_message: null,
    created_at: now,
    updated_at: now,
    native_uri: nativeMedia?.uri ?? null,
    native_preview_url: nativeMedia?.previewUrl ?? null,
    style: presetStyle,
  };

  // On Native Android, store only the ContentResolver URI reference (ZERO video duplication in IndexedDB!)
  if (!nativeMedia && payload.file) {
    await idbSaveMediaBlob(id, payload.file, filename);
  }
  await idbSaveJob(job);

  if (useCloud) {
    void runCloudJobPipeline(job, payload.file);
  } else if (payload.file) {
    void runOnDevicePipeline(job, payload.file);
  }
  return job;
}

export async function browserSaveJobStyle(jobId: string, style: CaptionStyle): Promise<CaptionStyle> {
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found");
  job.style = normalizeCaptionStyle({ ...style });
  job.updated_at = nowIso();
  await idbSaveJob(job);
  return job.style;
}

export async function browserApplyBgToAllSegments(
  jobId: string,
  bg: CaptionBackgroundStyle,
): Promise<{ style: CaptionStyle; segments: SegmentItem[] }> {
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found");
  job.style = normalizeCaptionStyle({
    ...job.style,
    bg_enabled: bg.bg_enabled,
    bg_color: bg.bg_color,
    bg_opacity: bg.bg_opacity,
    bg_padding_x: bg.bg_padding_x,
    bg_padding_y: bg.bg_padding_y,
    bg_border_radius: bg.bg_border_radius,
  });
  job.updated_at = nowIso();
  await idbSaveJob(job);

  const segs = await idbGetSegments(jobId);
  for (const seg of segs) {
    if (seg.bg_override) {
      seg.bg_override = null;
      await idbPutSegment(seg);
    }
  }
  return { style: job.style, segments: await idbGetSegments(jobId) };
}

export async function browserRetranslateProjectTarget(
  jobId: string,
  newTargetLanguage: string,
): Promise<{ job: StoredJob; segments: SegmentItem[]; provider: string; model: string }> {
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found");
  const segs = await idbGetSegments(jobId);
  const normTarget = (newTargetLanguage || "en").trim().toLowerCase().split("-")[0];
  const srcLang = job.detected_language || job.source_language || "ar";

  if (!segs.length) {
    job.target_language = normTarget;
    job.target_is_rtl = isRtlLang(normTarget);
    job.updated_at = nowIso();
    await idbSaveJob(job);
    return { job, segments: segs, provider: "passthrough", model: "passthrough" };
  }

  const customGlossary = await idbEnsureGlossarySeeded();
  const res = await retranslateSegmentsCloud({
    sourceLanguage: srcLang,
    targetLanguage: normTarget,
    segments: segs.map((s) => ({ id: s.id, text: s.original_text })),
    glossary: customGlossary,
  });

  const updatedSegs: SegmentItem[] = [];
  const missingIds: number[] = [];
  for (const seg of segs) {
    const rawTr = res.translations.get(seg.id);
    if (!rawTr) {
      missingIds.push(seg.id);
    }
    const polished = rawTr
      ? applyScholarlyGlossary(seg.original_text, rawTr, srcLang, normTarget, customGlossary)
      : "";
    const updated: SegmentItem = {
      ...seg,
      english_text: polished,
      cps: computeCps(polished || seg.original_text, seg.start_sec, seg.end_sec),
      uncertain: !rawTr || seg.uncertain,
      uncertainty_reason: !rawTr ? "Missing translation — tap Retry Missing Translations" : seg.uncertainty_reason,
      // Strictly preserve original timestamps, ordering, word timings, and per-caption background overrides!
      words: (seg.words || []).map((w) => ({ ...w })),
      bg_override: seg.bg_override ? { ...seg.bg_override } : null,
    };
    await idbPutSegment(updated);
    updatedSegs.push(updated);
  }

  const allComplete = missingIds.length === 0;
  job.target_language = normTarget;
  job.target_is_rtl = isRtlLang(normTarget);
  job.status = allComplete ? "completed" : "partial_translation";
  job.missing_translation_ids = missingIds;
  job.translation_coverage = {
    total: updatedSegs.length,
    translated: updatedSegs.length - missingIds.length,
    missing: missingIds.length,
    complete: allComplete,
  };
  job.translation_provider = res.provider || job.translation_provider;
  job.translation_model = res.translationModel || job.translation_model;
  job.translation_route_reason = res.routeReason || null;
  job.fallback_used = Boolean(job.fallback_used || res.fallbackUsed);
  job.stage_message = allComplete
    ? `Translated ${updatedSegs.length}/${updatedSegs.length} captions to ${normTarget.toUpperCase()} via ${formatModelDisplayName(res.provider, res.translationModel)}`
    : `Translated ${updatedSegs.length - missingIds.length}/${updatedSegs.length} captions (${missingIds.length} missing — tap Retry Missing)`;
  job.error_message = allComplete
    ? null
    : `${missingIds.length} segment(s) did not complete translation. Successful translations were kept; tap Retry Missing Translations.`;
  job.updated_at = nowIso();
  await idbSaveJob(job);

  void syncProjectToAccountCloud({
    projectId: job.id,
    title: job.filename,
    sourceLanguage: srcLang,
    targetLanguage: normTarget,
    durationSec: job.duration_sec || 0,
    asrProvider: job.asr_provider,
    translationProvider: job.translation_provider,
    style: job.style,
    segments: updatedSegs,
  });

  return {
    job,
    segments: updatedSegs,
    provider: res.provider,
    model: res.translationModel,
  };
}

/**
 * Retries ONLY caption segments whose translation is missing without repeating ASR or overwriting
 * already-translated or manually edited captions.
 */
export async function browserRetryMissingTranslations(
  jobId: string,
): Promise<{ job: StoredJob; segments: SegmentItem[]; recoveredCount: number; remainingMissing: number }> {
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found");
  const segs = await idbGetSegments(jobId);
  const missingSegs = segs.filter((s) => !s.english_text.trim() && s.original_text.trim());
  if (missingSegs.length === 0) {
    job.status = "completed";
    job.missing_translation_ids = [];
    job.translation_coverage = { total: segs.length, translated: segs.length, missing: 0, complete: true };
    job.error_message = null;
    job.updated_at = nowIso();
    await idbSaveJob(job);
    return { job, segments: segs, recoveredCount: 0, remainingMissing: 0 };
  }

  const srcLang = job.detected_language || job.source_language || "ar";
  const normTarget = (job.target_language || "en").trim().toLowerCase().split("-")[0];
  const customGlossary = await idbEnsureGlossarySeeded();
  const res = await retranslateSegmentsCloud({
    sourceLanguage: srcLang,
    targetLanguage: normTarget,
    segments: missingSegs.map((s) => ({ id: s.id, text: s.original_text })),
    glossary: customGlossary,
  });

  let recoveredCount = 0;
  for (const seg of missingSegs) {
    const rawTr = res.translations.get(seg.id);
    if (!rawTr) continue;
    const polished = applyScholarlyGlossary(seg.original_text, rawTr, srcLang, normTarget, customGlossary);
    const updated: SegmentItem = {
      ...seg,
      english_text: polished,
      cps: computeCps(polished || seg.original_text, seg.start_sec, seg.end_sec),
      uncertain: false,
      uncertainty_reason: null,
      words: (seg.words || []).map((w) => ({ ...w })),
      bg_override: seg.bg_override ? { ...seg.bg_override } : null,
    };
    await idbPutSegment(updated);
    recoveredCount++;
  }

  const refreshed = await idbGetSegments(jobId);
  const stillMissingIds = refreshed.filter((s) => !s.english_text.trim()).map((s) => s.id);
  const complete = stillMissingIds.length === 0;
  job.status = complete ? "completed" : "partial_translation";
  job.progress = complete ? 100 : 94;
  job.missing_translation_ids = stillMissingIds;
  job.translation_coverage = {
    total: refreshed.length,
    translated: refreshed.length - stillMissingIds.length,
    missing: stillMissingIds.length,
    complete,
  };
  job.translation_provider = res.provider || job.translation_provider;
  job.translation_model = res.translationModel || job.translation_model;
  job.translation_route_reason = res.routeReason || job.translation_route_reason;
  job.fallback_used = Boolean(job.fallback_used || res.fallbackUsed);
  job.uncertain_count = refreshed.filter((s) => s.uncertain).length;
  job.stage_message = complete
    ? `Completed · All ${refreshed.length} captions translated via ${formatModelDisplayName(res.provider, res.translationModel)}`
    : `Recovered ${recoveredCount} caption(s); ${stillMissingIds.length} still missing`;
  job.error_message = complete
    ? null
    : `${stillMissingIds.length} caption(s) still untranslated. Tap Retry Missing Translations or edit inline.`;
  job.updated_at = nowIso();
  await idbSaveJob(job);

  return { job, segments: refreshed, recoveredCount, remainingMissing: stillMissingIds.length };
}

export async function browserUpdateSegment(
  jobId: string,
  segmentId: number,
  body: {
    original_text?: string;
    english_text?: string;
    speaker?: string | null;
    start_sec?: number;
    end_sec?: number;
    bg_override?: CaptionBackgroundStyle | null;
  },
): Promise<SegmentItem> {
  const segs = await idbGetSegments(jobId);
  const seg = segs.find((s) => s.id === segmentId);
  if (!seg) throw new Error("Caption segment not found");
  const textOrTimingChanged =
    body.original_text !== undefined ||
    body.english_text !== undefined ||
    body.start_sec !== undefined ||
    body.end_sec !== undefined;
  const updated: SegmentItem = {
    ...seg,
    original_text: body.original_text !== undefined ? body.original_text : seg.original_text,
    english_text: body.english_text !== undefined ? body.english_text : seg.english_text,
    speaker: body.speaker !== undefined ? body.speaker : seg.speaker,
    start_sec: body.start_sec !== undefined ? Math.max(0, body.start_sec) : seg.start_sec,
    end_sec: body.end_sec !== undefined ? Math.max((body.start_sec ?? seg.start_sec) + 0.2, body.end_sec) : seg.end_sec,
    bg_override: body.bg_override !== undefined ? body.bg_override : (seg.bg_override ?? null),
    edited: textOrTimingChanged ? true : seg.edited,
    uncertain: textOrTimingChanged ? false : seg.uncertain,
    uncertainty_reason: textOrTimingChanged ? null : seg.uncertainty_reason,
  };
    updated.cps = computeCps(updated.english_text || updated.original_text, updated.start_sec, updated.end_sec);
    updated.words = preserveOrRescaleWordTimings(
      seg.words || [],
      seg.original_text,
      updated.original_text,
      seg.start_sec,
      seg.end_sec,
      updated.start_sec,
      updated.end_sec,
    );
    await idbPutSegment(updated);
    return updated;
  }

  export async function browserRetranslateSegment(jobId: string, segmentId: number): Promise<{
    segment: SegmentItem;
    provider: string;
    model: string;
  }> {
    const job = await idbGetJob(jobId);
    if (!job) throw new Error("Project not found");
    const segs = await idbGetSegments(jobId);
    const seg = segs.find((s) => s.id === segmentId);
    if (!seg) throw new Error("Caption segment not found");
    const customGlossary = await idbEnsureGlossarySeeded();
    const res = await retranslateSegmentsCloud({
      sourceLanguage: job.detected_language || job.source_language || "ar",
      targetLanguage: job.target_language || "en",
      segments: [{ id: seg.id, text: seg.original_text }],
      glossary: customGlossary,
    });
    const rawEn = res.translations.get(seg.id) || seg.english_text;
    const polished = applyScholarlyGlossary(
      seg.original_text,
      rawEn,
      job.detected_language || job.source_language || "ar",
      job.target_language || "en",
      customGlossary,
    );
    const updated: SegmentItem = {
      ...seg,
      english_text: polished,
      cps: computeCps(polished || seg.original_text, seg.start_sec, seg.end_sec),
      edited: true,
      uncertain: false,
      uncertainty_reason: null,
      // Strictly preserve existing word-level timing metadata untouched!
      words: (seg.words || []).map((w) => ({ ...w })),
    };
    await idbPutSegment(updated);
    return { segment: updated, provider: res.provider, model: res.translationModel };
  }

  export async function browserRenameJob(jobId: string, newTitle: string): Promise<JobSummary> {
    const job = await idbGetJob(jobId);
    if (!job) throw new Error("Project not found");
    const clean = newTitle.trim().slice(0, 120);
    if (!clean) throw new Error("Project title cannot be empty.");
    job.filename = clean;
    job.updated_at = nowIso();
    await idbSaveJob(job);
    return job;
  }

  export async function browserDuplicateJob(jobId: string): Promise<JobSummary> {
    const job = await idbGetJob(jobId);
    if (!job) throw new Error("Project not found");
    const segs = await idbGetSegments(jobId);
    const mediaRec = job.native_uri ? null : await idbGetMediaBlob(jobId);
    const newId = makeId("job");
    const now = nowIso();
    const copy: StoredJob = {
      ...job,
      id: newId,
      filename: `${job.filename.replace(/\s*\(Copy\)$/i, "")} (Copy)`,
      export_count: 0,
      created_at: now,
      updated_at: now,
      style: { ...job.style },
    };
    if (mediaRec?.blob) {
      await idbSaveMediaBlob(newId, mediaRec.blob, copy.filename);
    }
    await idbSaveJob(copy);
    await idbReplaceSegments(
      newId,
      segs.map(({ id: _id, ...rest }) => ({ ...rest, job_id: newId })),
    );
    return copy;
  }

export async function browserInsertSegment(
  jobId: string,
  body: { start_sec: number; end_sec: number; original_text: string; english_text: string },
): Promise<SegmentItem> {
  const segs = await idbGetSegments(jobId);
  const nextItem: Omit<SegmentItem, "id"> = {
    job_id: jobId,
    seq: segs.length + 1,
    start_sec: Math.max(0, body.start_sec),
    end_sec: Math.max(body.start_sec + 0.5, body.end_sec),
    speaker: null,
    original_text: body.original_text,
    english_text: body.english_text,
    confidence: null,
    cps: computeCps(body.english_text || body.original_text, body.start_sec, body.end_sec),
    uncertain: false,
    uncertainty_reason: null,
    edited: true,
    words: projectWordTimings(body.start_sec, body.end_sec, body.original_text),
  };
  const merged = [...segs.map(({ id: _id, ...rest }) => rest), nextItem].sort((a, b) => a.start_sec - b.start_sec);
  const saved = await idbReplaceSegments(jobId, merged);
  const job = await idbGetJob(jobId);
  if (job) {
    job.segment_count = saved.length;
    await idbSaveJob(job);
  }
  return saved.find((s) => Math.abs(s.start_sec - nextItem.start_sec) < 0.01 && s.english_text === nextItem.english_text) ?? saved[saved.length - 1];
}

export async function browserDeleteSegment(jobId: string, segmentId: number): Promise<void> {
  await idbDeleteSegment(segmentId);
  const remaining = await idbGetSegments(jobId);
  const job = await idbGetJob(jobId);
  if (job) {
    job.segment_count = remaining.length;
    await idbSaveJob(job);
  }
}

export async function browserSplitSegment(
  jobId: string,
  segmentId: number,
  splitAtSec?: number,
): Promise<SegmentItem[]> {
  const segs = await idbGetSegments(jobId);
  const idx = segs.findIndex((s) => s.id === segmentId);
  if (idx < 0) throw new Error("Segment not found");
  const seg = segs[idx];
  const mid = splitAtSec && splitAtSec > seg.start_sec + 0.2 && splitAtSec < seg.end_sec - 0.2
    ? splitAtSec
    : Math.round(((seg.start_sec + seg.end_sec) / 2) * 1000) / 1000;

  const splitText = (txt: string): [string, string] => {
    const words = txt.trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return [txt, txt];
    const half = Math.ceil(words.length / 2);
    return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
  };

  const [o1, o2] = splitText(seg.original_text);
  const [e1, e2] = splitText(seg.english_text);
  const left: Omit<SegmentItem, "id"> = {
    ...seg,
    end_sec: mid,
    original_text: o1,
    english_text: e1,
    cps: computeCps(e1 || o1, seg.start_sec, mid),
    edited: true,
    words: projectWordTimings(seg.start_sec, mid, o1),
  };
  const right: Omit<SegmentItem, "id"> = {
    ...seg,
    start_sec: mid,
    original_text: o2,
    english_text: e2,
    cps: computeCps(e2 || o2, mid, seg.end_sec),
    edited: true,
    words: projectWordTimings(mid, seg.end_sec, o2),
  };
  const next = [
    ...segs.slice(0, idx).map(({ id: _id, ...r }) => r),
    left,
    right,
    ...segs.slice(idx + 1).map(({ id: _id, ...r }) => r),
  ];
  const saved = await idbReplaceSegments(jobId, next);
  const job = await idbGetJob(jobId);
  if (job) {
    job.segment_count = saved.length;
    await idbSaveJob(job);
  }
  return saved;
}

export async function browserMergeSegments(
  jobId: string,
  firstId: number,
  secondId: number,
): Promise<SegmentItem[]> {
  const segs = await idbGetSegments(jobId);
  const a = segs.find((s) => s.id === firstId);
  const b = segs.find((s) => s.id === secondId);
  if (!a || !b) throw new Error("Segments not found");
  const first = a.start_sec <= b.start_sec ? a : b;
  const second = first === a ? b : a;
  const orig = `${first.original_text} ${second.original_text}`.trim();
  const eng = `${first.english_text} ${second.english_text}`.trim();
  const merged: Omit<SegmentItem, "id"> = {
    ...first,
    end_sec: Math.max(first.end_sec, second.end_sec),
    original_text: orig,
    english_text: eng,
    cps: computeCps(eng || orig, first.start_sec, Math.max(first.end_sec, second.end_sec)),
    edited: true,
    words: projectWordTimings(first.start_sec, Math.max(first.end_sec, second.end_sec), orig),
  };
  const next = segs
    .filter((s) => s.id !== second.id)
    .map((s) => (s.id === first.id ? merged : (({ id: _id, ...r }) => r)(s)));
  const saved = await idbReplaceSegments(jobId, next);
  const job = await idbGetJob(jobId);
  if (job) {
    job.segment_count = saved.length;
    await idbSaveJob(job);
  }
  return saved;
}

export async function browserFindReplace(
  jobId: string,
  body: { find_text: string; replace_text: string; track: "english" | "original" | "both"; case_sensitive?: boolean },
): Promise<{ replaced_segments: number; segments: SegmentItem[] }> {
  const segs = await idbGetSegments(jobId);
  const flags = body.case_sensitive ? "g" : "gi";
  const escaped = body.find_text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, flags);
  let replaced = 0;
  for (const s of segs) {
    let changed = false;
    if (body.track === "english" || body.track === "both") {
      const n = s.english_text.replace(re, body.replace_text);
      if (n !== s.english_text) {
        s.english_text = n;
        changed = true;
      }
    }
    if (body.track === "original" || body.track === "both") {
      const n = s.original_text.replace(re, body.replace_text);
      if (n !== s.original_text) {
        s.original_text = n;
        changed = true;
      }
    }
    if (changed) {
      s.edited = true;
      s.cps = computeCps(s.english_text || s.original_text, s.start_sec, s.end_sec);
      await idbPutSegment(s);
      replaced++;
    }
  }
  return { replaced_segments: replaced, segments: await idbGetSegments(jobId) };
}

export async function browserRestoreSegments(jobId: string, segments: SegmentItem[]): Promise<SegmentItem[]> {
  return idbReplaceSegments(
    jobId,
    segments.map(({ id: _id, ...rest }) => rest),
  );
}

export async function browserCancelJob(jobId: string): Promise<JobSummary> {
  cancelledCloudJobs.add(jobId);
  if (workerInstance) {
    workerInstance.postMessage({ type: "cancel_job", jobId });
  }
  const job = await idbGetJob(jobId);
  if (!job) throw new Error("Project not found");
  job.status = "cancelled";
  job.stage_message = "Cancelling job…";
  await idbSaveJob(job);
  return job;
}

export async function browserRetryJob(
  jobId: string,
  overrides?: {
    whisper_model?: string;
    translation_model?: string;
    source_language?: string;
    target_language?: string;
  },
): Promise<JobSummary> {
  const job = await idbGetJob(jobId);
  const mediaRec = job?.native_uri ? null : await idbGetMediaBlob(jobId);
  if (!job || (!job.native_uri && !mediaRec?.blob)) {
    throw new Error("Original video not available in local storage.");
  }
  if (overrides?.whisper_model) job.whisper_model = overrides.whisper_model;
  if (overrides?.translation_model) job.translation_model = overrides.translation_model;
  if (overrides?.source_language) job.source_language = overrides.source_language;
  if (overrides?.target_language) job.target_language = overrides.target_language;

  const aiMode = await getAiExecutionMode();
  const useCloud = aiMode === "cloud_ai" || Boolean(job.native_uri);
  const routingPrefs = getCloudAiRoutingPrefs();
  const plannedRoute = describeEffectiveCloudRouting(routingPrefs, getCachedCloudProvidersCatalog(), job.target_language);
  job.status = "queued";
  job.progress = 1;
  job.error_message = null;
  job.fallback_used = false;
  job.route_reason = null;
  job.translation_route_reason = null;
  job.stage_message = useCloud
    ? `Retrying · Transcribing with ${plannedRoute.asrLabel} → Translating with ${plannedRoute.mtLabel}…`
    : "Re-running on-device AI…";
  await idbSaveJob(job);
  if (useCloud) {
    void runCloudJobPipeline(job, mediaRec?.blob ?? null);
  } else if (mediaRec?.blob) {
    void runOnDevicePipeline(job, mediaRec.blob);
  }
  return job;
}

export async function browserDeleteJob(jobId: string): Promise<void> {
  const mUrl = mediaObjectUrls.get(jobId);
  if (mUrl) {
    URL.revokeObjectURL(mUrl);
    mediaObjectUrls.delete(jobId);
  }
  await idbSetSetting(ckptKey(jobId), []).catch(() => undefined);
  await idbDeleteJob(jobId);
}

export async function browserFetchExportEstimate(
  jobId: string,
  resolution: string,
): Promise<{ estimated_mb: number; resolution: string }> {
  const job = await idbGetJob(jobId);
  const dur = job?.duration_sec ?? 30;
  const mbps = resolution === "1080p" ? 4.5 : resolution === "720p" ? 2.4 : 3.0;
  return {
    estimated_mb: Math.max(0.4, Math.round(((dur * mbps) / 8) * 10) / 10),
    resolution,
  };
}

export async function browserCreateVideoExport(
  jobId: string,
  body: {
    resolution: "original" | "1080p" | "720p";
    encoder: "auto" | "qsv" | "cpu";
    quality_mode?: "fast" | "balanced" | "best";
    codec?: "h264" | "hevc";
    burn_in: boolean;
    soft_subtitles: boolean;
    include_speakers: boolean;
    style: CaptionStyle;
  },
): Promise<ExportRecord> {
  const job = await idbGetJob(jobId);
  const segments = await idbGetSegments(jobId);
  const useNativeAndroid = Boolean(job?.native_uri && isNativeAndroidMediaAvailable());
  const mediaRec = useNativeAndroid ? null : await idbGetMediaBlob(jobId);
  if (!job || (!useNativeAndroid && !mediaRec?.blob)) {
    throw new Error("Source media missing from device storage.");
  }
  if (runningBrowserExportJobIds.has(jobId)) {
    throw new Error("An MP4 export is already running for this project. Wait for it to finish or cancel it first.");
  }
  runningBrowserExportJobIds.add(jobId);

  // Enforce safe 720p cap on <=4 GB devices when low-RAM tier is detected
  let effectiveRes = body.resolution;
  if (useNativeAndroid) {
    const memInfo = await nativeGetDeviceMemoryInfo();
    if (memInfo?.isLowRamTier && effectiveRes === "1080p") {
      effectiveRes = "720p";
    }
  } else {
    const caps = await getDeviceCaps();
    if (caps.isLowRamDevice && effectiveRes === "original" && (job.video_width || 0) > 1280) {
      effectiveRes = "720p";
    }
  }

  const expId = makeId("exp");
  const baseName = job.filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const outName = `${baseName}_${body.style.caption_mode}_${effectiveRes}.mp4`;
  const now = nowIso();

  const qualityMode = body.quality_mode || "balanced";
  const codec = body.codec || "h264";
  const record: ExportRecord = {
    id: expId,
    job_id: jobId,
    job_filename: job.filename,
    status: "preparing",
    progress: 2,
    stage_message: useNativeAndroid
      ? `Preparing native Android Media3 hardware MP4 export (${qualityMode})…`
      : `Preparing ${qualityMode} hardware-accelerated MP4 render…`,
    resolution: effectiveRes,
    quality_mode: qualityMode,
    codec,
    encoder_requested: body.encoder,
    encoder_used: useNativeAndroid ? "android_media3_transformer" : "webcodecs_stream",
    speed_ratio: null,
    eta_sec: null,
    elapsed_sec: 0,
    caption_mode: body.style.caption_mode,
    burn_in: body.burn_in,
    soft_subtitles: body.soft_subtitles,
    output_path: useNativeAndroid ? `Movies/BayanStudio/${outName}` : `device-downloads://${outName}`,
    output_filename: outName,
    download_url: "",
    native_file_path: null,
    file_size_bytes: 0,
    duration_sec: job.duration_sec,
    error_message: null,
    created_at: now,
    updated_at: now,
  };

  cancelledExports.delete(expId);
  await idbSaveExport(record);

  // Serialize every IDB export write so an in-flight progress tick can NEVER overwrite "completed"
  let exportWriteChain: Promise<void> = Promise.resolve();
  const enqueueExportSave = (blob?: Blob): Promise<void> => {
    const snap: ExportRecord = { ...record };
    exportWriteChain = exportWriteChain
      .then(() => idbSaveExport(snap, blob))
      .catch(() => idbSaveExport(snap, blob));
    return exportWriteChain;
  };

  if (useNativeAndroid && job.native_uri) {
    void (async () => {
      try {
        const res = await nativeExportSubtitledVideo({
          exportId: expId,
          sourceUri: job.native_uri!,
          outputFilename: outName,
          segments,
          style: body.style,
          sourceLanguage: job.detected_language || job.source_language || "ar",
          targetLanguage: job.target_language || "en",
          resolution: effectiveRes,
          qualityMode,
          codec,
          burnIn: body.burn_in,
          includeSpeakers: body.include_speakers,
          onProgress: (pct, stage) => {
            record.status = pct >= 92 ? "finalizing" : pct >= 12 ? "encoding" : "preparing";
            record.progress = pct;
            record.stage_message = stage;
            record.updated_at = nowIso();
            void enqueueExportSave();
          },
        });
        record.status = "completed";
        record.progress = 100;
        record.stage_message = `Rendered natively via ${res.encoderUsed}`;
        record.encoder_used = res.encoderUsed;
        record.output_filename = res.filename || outName;
        record.output_path = res.filePath;
        record.native_file_path = res.filePath;
        record.download_url = res.contentUri || res.filePath;
        record.file_size_bytes = res.sizeBytes;
        record.duration_sec = res.durationSec || job.duration_sec;
        record.updated_at = nowIso();
        await enqueueExportSave();

        const latestJob = await idbGetJob(jobId);
        if (latestJob) {
          latestJob.export_count = (await idbListExports(jobId)).filter((e) => e.status === "completed").length;
          await idbSaveJob(latestJob);
        }
      } catch (err) {
        record.status = cancelledExports.has(expId) ? "cancelled" : "failed";
        record.error_message = err instanceof Error ? err.message : String(err);
        record.stage_message = record.status === "cancelled" ? "Export cancelled" : "Native Media3 render failed";
        record.updated_at = nowIso();
        await enqueueExportSave();
      } finally {
        runningBrowserExportJobIds.delete(jobId);
      }
    })();
    return record;
  }

  // Browser Streaming WebCodecs / Desktop Native Hardware FFmpeg QSV/MF path
  void (async () => {
    try {
      const { renderBurnedInVideoClientSide } = await import("./videoBurnIn");
      const softSrtText = body.soft_subtitles
        ? buildSubtitleFileContent(
            segments,
            "srt",
            body.style.caption_mode === "original" ? "original" : body.style.caption_mode === "bilingual" ? "bilingual" : "english",
            body.style,
            job.detected_language || job.source_language,
            job.target_language,
          )
        : undefined;
      const res = await renderBurnedInVideoClientSide({
        mediaBlob: mediaRec!.blob,
        mediaKind: job.media_kind,
        sourceFilename: job.filename,
        segments,
        style: body.style,
        sourceLanguage: job.detected_language || job.source_language || "ar",
        targetLanguage: job.target_language || "en",
        resolution: effectiveRes,
        qualityMode,
        codec,
        encoderPreference: body.encoder,
        includeSpeakers: body.include_speakers,
        burnIn: body.burn_in,
        softSrtText,
        onProgress: (pct, stage, phase, telemetry) => {
          record.status = phase || (pct >= 94 ? "muxing" : pct >= 86 ? "encoding" : pct >= 10 ? "rendering" : "preparing");
          record.progress = pct;
          record.stage_message = stage;
          if (telemetry) {
            record.speed_ratio = telemetry.speedRatio;
            record.eta_sec = telemetry.etaSec;
            record.elapsed_sec = telemetry.elapsedSec;
            if (telemetry.encoderUsed) record.encoder_used = telemetry.encoderUsed;
          }
          record.updated_at = nowIso();
          void enqueueExportSave();
        },
        isCancelled: () => cancelledExports.has(expId),
      });

      const finalName = res.nativeFilename || outName.replace(/\.mp4$/i, res.extension);
      const blobUrl = res.blob ? URL.createObjectURL(res.blob) : "";
      if (blobUrl) exportObjectUrls.set(expId, blobUrl);

      record.status = "completed";
      record.progress = 100;
      record.stage_message = `Rendered via ${res.encoderUsed} (${res.speedRatio}× realtime · ${res.elapsedSec}s)`;
      record.encoder_used = res.encoderUsed;
      record.speed_ratio = res.speedRatio;
      record.eta_sec = 0;
      record.elapsed_sec = res.elapsedSec;
      record.output_filename = finalName;
      record.output_path = res.nativeFilePath || `device-downloads://${finalName}`;
      record.native_file_path = res.nativeFilePath || null;
      record.download_url = blobUrl || (res.nativeFilePath || "");
      record.file_size_bytes = res.blob ? res.blob.size : (res.sizeBytes || 0);
      record.duration_sec = res.durationSec;
      record.updated_at = nowIso();
      await enqueueExportSave(res.blob || undefined);

      const latestJob = await idbGetJob(jobId);
      if (latestJob) {
        latestJob.export_count = (await idbListExports(jobId)).filter((e) => e.status === "completed").length;
        await idbSaveJob(latestJob);
      }
    } catch (err) {
      record.status = cancelledExports.has(expId) ? "cancelled" : "failed";
      record.error_message = err instanceof Error ? err.message : String(err);
      record.stage_message = record.status === "cancelled" ? "Export cancelled" : "Render failed";
      record.updated_at = nowIso();
      await enqueueExportSave();
    } finally {
      runningBrowserExportJobIds.delete(jobId);
    }
  })();

  return record;
}

export async function browserRetryExport(exportId: string): Promise<ExportRecord> {
  const prev = await idbGetExport(exportId);
  if (!prev) throw new Error("Previous export record not found.");
  const job = await idbGetJob(prev.job_id);
  if (!job) throw new Error("Project not found for export retry.");
  return browserCreateVideoExport(prev.job_id, {
    resolution: (prev.resolution === "1080p" || prev.resolution === "720p" ? prev.resolution : "original"),
    encoder: (prev.encoder_requested === "qsv" || prev.encoder_requested === "cpu" ? prev.encoder_requested : "auto"),
    burn_in: prev.burn_in,
    soft_subtitles: prev.soft_subtitles,
    include_speakers: false,
    style: job.style,
  });
}

export async function browserListExports(jobId?: string): Promise<ExportRecord[]> {
  const list = await idbListExports(jobId);
  for (const exp of list) {
    if (exp.status === "completed") {
      let url = exportObjectUrls.get(exp.id);
      if (!url) {
        const b = await idbGetExportBlob(exp.id);
        if (b?.blob) {
          url = URL.createObjectURL(b.blob);
          exportObjectUrls.set(exp.id, url);
        }
      }
      if (url) exp.download_url = url;
    }
  }
  return list;
}

export async function browserCancelExport(exportId: string): Promise<ExportRecord> {
  cancelledExports.add(exportId);
  if (isNativeAndroidMediaAvailable()) {
    await nativeCancelExport(exportId);
  }
  const rec = await idbGetExport(exportId);
  if (!rec) throw new Error("Export not found");
  rec.status = "cancelled";
  rec.stage_message = "Cancelling render…";
  await idbSaveExport(rec);
  return rec;
}

export async function browserDeleteExport(exportId: string): Promise<void> {
  const url = exportObjectUrls.get(exportId);
  if (url) {
    URL.revokeObjectURL(url);
    exportObjectUrls.delete(exportId);
  }
  await idbDeleteExport(exportId);
}

/**
 * Triggers direct browser download or native Android Share sheet (when running in Capacitor).
 */
export async function browserSaveOrShareExport(exportId: string, shareOnMobile = false): Promise<void> {
  const rec = await idbGetExport(exportId);
  if (!rec) throw new Error("Export record not found.");

  // Native Android FileProvider Share / Save sheet (0 MB WebView RAM copy!)
  if (rec.native_file_path && isNativeAndroidMediaAvailable()) {
    await nativeShareExport(rec.native_file_path, `Bayan Studio — ${rec.output_filename}`);
    return;
  }

  // Windows Electron Desktop: Reveal native exported MP4 directly in Explorer or open Downloads folder
  const desk =
    typeof window !== "undefined"
      ? (window as unknown as {
          bayanDesktop?: {
            openDownloadsFolder?: () => Promise<boolean>;
            revealFile?: (filePath: string) => Promise<boolean>;
          };
        }).bayanDesktop
      : undefined;
  if (rec.native_file_path && desk?.revealFile) {
    const shown = await desk.revealFile(rec.native_file_path);
    if (shown) return;
  }
  if (shareOnMobile && desk?.openDownloadsFolder) {
    const opened = await desk.openDownloadsFolder();
    if (opened) return;
  }

  const blobRec = await idbGetExportBlob(exportId);
  if (!blobRec?.blob) throw new Error("Exported video blob not found locally. Tap Retry Render to regenerate.");

  // Native Web Share API (Android Chrome / PWA / Capacitor WebView) when requested
  if (shareOnMobile && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const file = new File([blobRec.blob], rec.output_filename, { type: blobRec.blob.type || "video/mp4" });
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: "Bayan Studio — Translated Video",
        text: `Exported with Bayan Studio (${rec.output_filename})`,
        files: [file],
      });
      return;
    }
  }

  // Standard direct file download (works on Web, PWA, Electron Desktop)
  let url = exportObjectUrls.get(exportId);
  if (!url) {
    url = URL.createObjectURL(blobRec.blob);
    exportObjectUrls.set(exportId, url);
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = rec.output_filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function browserDownloadSubtitleTrack(
  jobId: string,
  format: "txt" | "srt" | "vtt" | "ass",
  track: "english" | "original" | "bilingual",
): Promise<void> {
  const job = await idbGetJob(jobId);
  const segs = await idbGetSegments(jobId);
  if (!job) throw new Error("Project not found");
  if (!segs.length) throw new Error("No captions available to export yet.");
  const content = buildSubtitleFileContent(
    segs,
    format,
    track,
    job.style,
    job.detected_language || job.source_language,
    job.target_language,
  );
  const safeBase = job.filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_") || "bayan_subtitles";
  const filename = `${safeBase}_${track}.${format}`;

  // Android Capacitor WebView ignores <a href="blob:" download>; route through Capacitor Filesystem + Share!
  const cap =
    typeof window !== "undefined"
      ? (window as unknown as {
          Capacitor?: {
            isNativePlatform?: () => boolean;
            Plugins?: {
              Filesystem?: {
                writeFile: (opts: { path: string; data: string; directory: string; encoding: string }) => Promise<{ uri: string }>;
              };
              Share?: {
                share: (opts: { title: string; url: string; dialogTitle?: string }) => Promise<void>;
              };
            };
          };
        }).Capacitor
      : undefined;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem) {
    const written = await cap.Plugins.Filesystem.writeFile({
      path: filename,
      data: content,
      directory: "CACHE",
      encoding: "utf8",
    });
    if (cap.Plugins.Share && written?.uri) {
      await cap.Plugins.Share.share({
        title: `Bayan Studio — ${filename}`,
        url: written.uri,
        dialogTitle: `Save or Share ${filename}`,
      });
      return;
    }
  }

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function buildSilentToneSampleWav(durationSec = 12, sampleRate = 16000): Blob {
  const numSamples = Math.round(durationSec * sampleRate);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
    const val = Math.sin(2 * Math.PI * 220 * t) * 0.04 * env;
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

/**
 * V9.0.0 — Creates an instant offline interactive Sample Project (Arabic → English bilingual
 * with word-level timings) so new users can explore Caption Styling, AI Style Generator,
 * Translation, Timeline Editing, and Fast MP4 Export in 1 click without uploading a file.
 */
export async function browserCreateSampleProject(presetId = "lecture_bilingual"): Promise<JobSummary> {
  const jobId = makeId("sample");
  const now = nowIso();
  const sampleWav = buildSilentToneSampleWav(12, 16000);
  const style = normalizeCaptionStyle({ ...getPresetStyle(presetId), caption_mode: "bilingual" });
  const job: StoredJob = {
    id: jobId,
    filename: "Sample_Arabic_Lecture_Bayan_V9.wav",
    media_kind: "audio",
    file_size_bytes: sampleWav.size,
    duration_sec: 12,
    video_width: 1280,
    video_height: 720,
    video_fps: 24,
    status: "completed",
    stage_message: "Interactive sample project ready — try Style Presets, AI Style Generator, or Fast Export.",
    progress: 100,
    asr_provider: "sample_demo",
    translation_provider: "sample_demo",
    translation_model: "bayan-v9-demo",
    whisper_model: "bayan-v9-demo",
    source_language: "ar",
    target_language: "en",
    detected_language: "ar",
    detected_language_probability: 0.99,
    is_rtl: true,
    target_is_rtl: false,
    enable_diarization: false,
    chunk_count: 1,
    segment_count: 4,
    uncertain_count: 0,
    export_count: 0,
    speech_coverage: {
      coverage_pct: 100,
      missing_gaps_detected: 0,
      recovered_gaps: 0,
      unresolved_gaps: 0,
    },
    error_message: null,
    created_at: now,
    updated_at: now,
    style,
  };
  await idbSaveJob(job);
  await idbSaveMediaBlob(jobId, sampleWav, job.filename);

  const rawSamples = [
    {
      start_sec: 0.2,
      end_sec: 3.0,
      original_text: "بسم الله الرحمن الرحيم والحمد لله رب العالمين",
      english_text: "In the Name of Allah, the Most Merciful, and all praise belongs to Allah.",
    },
    {
      start_sec: 3.1,
      end_sec: 6.0,
      original_text: "طلب العلم فريضة ومن سلك طريقا يلتمس فيه علما سهل الله له طريقا إلى الجنة",
      english_text: "Whoever walks a path seeking beneficial knowledge, Allah makes easy a path to Paradise.",
    },
    {
      start_sec: 6.1,
      end_sec: 9.0,
      original_text: "قال الشيخ ابن عثيمين رحمه الله الإخلاص أساس قبول الأعمال",
      english_text: "Shaykh Ibn Uthaymeen (may Allah have mercy on him) said: Sincerity is the foundation of accepted deeds.",
    },
    {
      start_sec: 9.1,
      end_sec: 11.8,
      original_text: "جرب الآن تغيير الخط والأنيميشن وتصدير الفيديو بسرعة فائقة",
      english_text: "Try switching presets, testing the AI Style Generator, or exporting a fast MP4 now.",
    },
  ];
  const segInputs: Omit<SegmentItem, "id">[] = rawSamples.map((s, idx) => ({
    job_id: jobId,
    seq: idx + 1,
    start_sec: s.start_sec,
    end_sec: s.end_sec,
    speaker: null,
    original_text: s.original_text,
    english_text: s.english_text,
    confidence: 0.99,
    cps: computeCps(s.english_text, s.start_sec, s.end_sec),
    uncertain: false,
    uncertainty_reason: null,
    edited: false,
    words: projectWordTimings(s.start_sec, s.end_sec, s.english_text),
  }));
  await idbReplaceSegments(jobId, segInputs);
  return job;
}
