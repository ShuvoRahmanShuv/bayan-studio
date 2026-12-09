import type { ModelStatusItem } from "../types";

export type DeviceTier = "lightweight" | "balanced" | "high_accuracy";
export type AiExecutionMode = "cloud_ai" | "local_ai";

export interface BrowserModelSpec {
  id: string;
  short_id: string;
  name: string;
  kind: "asr" | "translation";
  repo_id: string;
  tier: DeviceTier;
  size_mb: number;
  ram_mb: number;
  cpu_speed: string;
  arabic_quality: string;
  license: string;
  recommended: boolean;
  dtype_wasm: string | Record<string, string>;
  dtype_webgpu: string | Record<string, string>;
  dtype_webgpu_no_f16?: string | Record<string, string>;
  notes: string;
}

export interface DeviceCapabilities {
  hasWebGpu: boolean;
  hasShaderF16: boolean;
  hasWebCodecs: boolean;
  hasSharedArrayBuffer: boolean;
  hasIndexedDb: boolean;
  hasCacheApi: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number;
  isMobile: boolean;
  isLowRamDevice: boolean;
  recommendedAiMode: AiExecutionMode;
  recommendedTier: DeviceTier;
  warnings: string[];
}

export const BROWSER_MODEL_CATALOG: BrowserModelSpec[] = [
  {
    id: "browser-whisper-tiny",
    short_id: "tiny",
    name: "Whisper Tiny (Lightweight · Mobile)",
    kind: "asr",
    repo_id: "onnx-community/whisper-tiny",
    tier: "lightweight",
    size_mb: 42,
    ram_mb: 521,
    cpu_speed: "Very Fast (~3.2× RT CPU)",
    arabic_quality: "Draft / Low-RAM Phones",
    license: "MIT",
    recommended: false,
    dtype_wasm: { encoder_model: "q8", decoder_model_merged: "q8" },
    dtype_webgpu: { encoder_model: "fp16", decoder_model_merged: "q4" },
    dtype_webgpu_no_f16: { encoder_model: "fp32", decoder_model_merged: "q4" },
    notes: "Smallest download (~42 MB). Fast on weak Android phones; use Balanced or High Accuracy for higher Arabic proper-noun accuracy.",
  },
  {
    id: "browser-whisper-small",
    short_id: "small",
    name: "Whisper Small (Balanced · Default)",
    kind: "asr",
    repo_id: "onnx-community/whisper-small",
    tier: "balanced",
    size_mb: 240,
    ram_mb: 1162,
    cpu_speed: "Balanced (~1.15× RT CPU)",
    arabic_quality: "Good MSA & Dialects",
    license: "MIT",
    recommended: true,
    dtype_wasm: { encoder_model: "q8", decoder_model_merged: "q8" },
    dtype_webgpu: { encoder_model: "fp16", decoder_model_merged: "q4" },
    dtype_webgpu_no_f16: { encoder_model: "fp32", decoder_model_merged: "q4" },
    notes: "Best speed-to-accuracy default for laptops and modern 6–8 GB smartphones. Runs cleanly on WebGPU or WASM CPU.",
  },
  {
    id: "browser-whisper-large-v3-turbo",
    short_id: "large-v3-turbo",
    name: "Whisper Large v3 Turbo (High Accuracy · WebGPU)",
    kind: "asr",
    repo_id: "onnx-community/whisper-large-v3-turbo",
    tier: "high_accuracy",
    size_mb: 540,
    ram_mb: 2300,
    cpu_speed: "Fast on WebGPU / Slow CPU",
    arabic_quality: "Best Arabic MSA, Dialects & Urdu",
    license: "MIT",
    recommended: false,
    dtype_wasm: { encoder_model: "q4", decoder_model_merged: "q4" },
    dtype_webgpu: { encoder_model: "q4f16", decoder_model_merged: "q4f16" },
    dtype_webgpu_no_f16: { encoder_model: "q4", decoder_model_merged: "q4" },
    notes: "Highest Arabic, Urdu, and Bengali accuracy. Recommended on 8+ GB laptops/desktops with WebGPU.",
  },
  {
    id: "browser-opus-mt-ar-en",
    short_id: "opus-mt-ar-en",
    name: "Opus-MT Arabic → English (Lightweight · Fast)",
    kind: "translation",
    repo_id: "Xenova/opus-mt-ar-en",
    tier: "lightweight",
    size_mb: 112,
    ram_mb: 603,
    cpu_speed: "Instant (~2.1 s / clip)",
    arabic_quality: "Fast Arabic → English + Scholarly Glossary",
    license: "Apache-2.0 / CC-BY-4.0",
    recommended: true,
    dtype_wasm: "q8",
    dtype_webgpu: "q8",
    notes: "Ultra-light (~108 MB) dedicated Arabic → English neural translator. Works even on 4 GB phones and pairs with Bayan Scholarly Glossary.",
  },
  {
    id: "browser-nllb-200-600m",
    short_id: "nllb-200-600m-int8",
    name: "NLLB-200 Distilled 600M (200 Languages · Dialects)",
    kind: "translation",
    repo_id: "Xenova/nllb-200-distilled-600M",
    tier: "balanced",
    size_mb: 870,
    ram_mb: 2899,
    cpu_speed: "Moderate (~15.7 s / clip)",
    arabic_quality: "MSA + Egyptian/Gulf/Levantine/Moroccan + Urdu/Bengali/Persian/Turkish",
    license: "CC-BY-NC-4.0",
    recommended: false,
    dtype_wasm: "q8",
    dtype_webgpu: "q8",
    notes: "Full 200-language dialect-aware translator (~855 MB quantized). Required for non-Arabic pairs (Urdu, Persian, Bengali, Turkish) or custom target languages.",
  },
];

export const TIER_PRESET_MAP: Record<DeviceTier, { whisperShort: string; translationShort: string; label: string; summary: string }> = {
  lightweight: {
    whisperShort: "tiny",
    translationShort: "opus-mt-ar-en",
    label: "Lightweight Mode",
    summary: "Whisper Tiny (~42 MB) + Opus-MT Ar→En (~108 MB). Best for weak phones & 4 GB RAM devices.",
  },
  balanced: {
    whisperShort: "small",
    translationShort: "opus-mt-ar-en",
    label: "Balanced Mode (Recommended)",
    summary: "Whisper Small (~240 MB) + Opus-MT Ar→En (~108 MB) or NLLB-200 for other languages. Best for laptops & modern phones.",
  },
  high_accuracy: {
    whisperShort: "large-v3-turbo",
    translationShort: "nllb-200-600m-int8",
    label: "High Accuracy Mode",
    summary: "Whisper Large v3 Turbo (~540 MB) + NLLB-200 600M (~855 MB). Best for desktops & WebGPU laptops (8+ GB RAM).",
  },
};

export function findBrowserModel(idOrShort: string, kind?: "asr" | "translation"): BrowserModelSpec {
  const clean = (idOrShort || "").toLowerCase();
  const match = BROWSER_MODEL_CATALOG.find(
    (m) =>
      (!kind || m.kind === kind) &&
      (m.id.toLowerCase() === clean ||
        m.short_id.toLowerCase() === clean ||
        m.repo_id.toLowerCase() === clean),
  );
  if (match) return match;
  if (kind === "translation") return BROWSER_MODEL_CATALOG.find((m) => m.short_id === "opus-mt-ar-en")!;
  return BROWSER_MODEL_CATALOG.find((m) => m.short_id === "small")!;
}

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  let hasWebGpu = false;
  let hasShaderF16 = false;
  try {
    const navGpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features?: Set<string> } | null> } }).gpu;
    if (navGpu) {
      const adapter = await navGpu.requestAdapter();
      if (adapter) {
        hasWebGpu = true;
        hasShaderF16 = Boolean(adapter.features?.has("shader-f16"));
      }
    }
  } catch {
    hasWebGpu = false;
  }

  const hasWebCodecs = typeof (globalThis as unknown as { VideoEncoder?: unknown }).VideoEncoder === "function";
  const hasSharedArrayBuffer = typeof SharedArrayBuffer !== "undefined" && Boolean(globalThis.crossOriginIsolated);
  const hasIndexedDb = typeof indexedDB !== "undefined";
  const hasCacheApi = typeof caches !== "undefined";
  const deviceMemoryGb =
    typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === "number"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory!
      : null;
  const hardwareConcurrency = navigator.hardwareConcurrency || 4;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isCapacitorNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  );
  const isLowRamDevice = isMobile || isCapacitorNative || (deviceMemoryGb !== null && deviceMemoryGb <= 6);

  // Mobile & 3 GB-6 GB devices ALWAYS default to Cloud AI (0 MB local AI RAM).
  // Desktop devices also get instant Cloud AI by default, with optional Local On-Device ONNX mode.
  const recommendedAiMode: AiExecutionMode = "cloud_ai";

  let recommendedTier: DeviceTier = "balanced";
  if (isLowRamDevice) {
    recommendedTier = "lightweight";
  } else {
    recommendedTier = "balanced";
  }

  const warnings: string[] = [];
  if (isLowRamDevice) {
    warnings.push(
      "Mobile / Low-RAM Optimization active: Cloud AI handles transcription and translation with zero local model downloads (0 MB AI RAM).",
    );
  }
  if (!hasWebCodecs && !isCapacitorNative) {
    warnings.push("WebCodecs H.264 encoder unavailable — video export uses MediaRecorder fallback or the native Android app.");
  }
  if (!hasCacheApi) {
    warnings.push("Cache API unavailable (private/incognito window?) — offline app shell cannot be persisted.");
  }

  return {
    hasWebGpu,
    hasShaderF16,
    hasWebCodecs,
    hasSharedArrayBuffer,
    hasIndexedDb,
    hasCacheApi,
    deviceMemoryGb,
    hardwareConcurrency,
    isMobile: isMobile || isCapacitorNative,
    isLowRamDevice,
    recommendedAiMode,
    recommendedTier,
    warnings,
  };
}

export async function inspectCachedModelBytes(
  repoId: string,
): Promise<{ cached: boolean; corrupted: boolean; bytes: number; fileCount: number; reason: string | null }> {
  if (typeof caches === "undefined") {
    return { cached: false, corrupted: false, bytes: 0, fileCount: 0, reason: null };
  }
  try {
    const cache = await caches.open("transformers-cache");
    const keys = await cache.keys();
    let bytes = 0;
    let onnxFiles = 0;
    let fileCount = 0;
    let hasConfig = false;
    let zeroByteFiles = 0;
    for (const req of keys) {
      if (req.url.includes(repoId)) {
        fileCount++;
        if (req.url.endsWith(".onnx")) onnxFiles++;
        if (req.url.endsWith("/config.json") || req.url.endsWith("config.json")) hasConfig = true;
        const resp = await cache.match(req);
        if (resp) {
          let size = 0;
          const cl = resp.headers.get("content-length");
          if (cl && /^\d+$/.test(cl)) {
            size = Number(cl);
          } else {
            const blob = await resp.clone().blob();
            size = blob.size;
          }
          if (size === 0) zeroByteFiles++;
          bytes += size;
        }
      }
    }
    const cached = onnxFiles >= 2 && hasConfig && zeroByteFiles === 0 && bytes > 5_000_000;
    const corrupted = !cached && fileCount > 0;
    const reason = corrupted
      ? zeroByteFiles > 0
        ? "Corrupted zero-byte shard found in local cache — click Repair / Re-download."
        : "Incomplete model cache detected (interrupted download) — click Repair / Re-download."
      : null;
    return { cached, corrupted, bytes, fileCount, reason };
  } catch {
    return { cached: false, corrupted: false, bytes: 0, fileCount: 0, reason: null };
  }
}

export function estimateDownloadSummary(
  whisperShort: string,
  translationShort: string,
  models: ModelStatusItem[],
  needsTranslation: boolean,
): { pendingMb: number; allCached: boolean; labels: string[] } {
  const asr = models.find((m) => m.kind === "asr" && (m.short_id === whisperShort || m.id === whisperShort));
  const mt = needsTranslation
    ? models.find((m) => m.kind === "translation" && (m.short_id === translationShort || m.id === translationShort))
    : undefined;
  let pendingMb = 0;
  const labels: string[] = [];
  if (asr && asr.state !== "ready") {
    pendingMb += asr.size_mb;
    labels.push(`${asr.short_id} (~${asr.size_mb} MB)`);
  }
  if (mt && mt.state !== "ready") {
    pendingMb += mt.size_mb;
    labels.push(`${mt.short_id} (~${mt.size_mb} MB)`);
  }
  return { pendingMb, allCached: pendingMb === 0, labels };
}

export async function clearCachedModel(repoId: string): Promise<number> {
  if (typeof caches === "undefined") return 0;
  let removed = 0;
  try {
    const cache = await caches.open("transformers-cache");
    const keys = await cache.keys();
    for (const req of keys) {
      if (req.url.includes(repoId)) {
        if (await cache.delete(req)) removed++;
      }
    }
  } catch {
    /* ignore */
  }
  return removed;
}

export async function buildBrowserModelStatusList(
  downloadProgress: Map<string, { state: ModelStatusItem["state"]; percent: number; downloaded_bytes: number; total_bytes: number; current_file: string; error: string | null }>,
): Promise<ModelStatusItem[]> {
  const list: ModelStatusItem[] = [];
  for (const spec of BROWSER_MODEL_CATALOG) {
    const live = downloadProgress.get(spec.id);
    const cacheInfo = await inspectCachedModelBytes(spec.repo_id);
    const state: ModelStatusItem["state"] =
      live?.state === "downloading"
        ? "downloading"
        : live?.state === "error"
          ? "error"
          : cacheInfo.cached
            ? "ready"
            : cacheInfo.corrupted
              ? "corrupted"
              : "not_downloaded";

    list.push({
      id: spec.id,
      short_id: spec.short_id,
      name: spec.name,
      kind: spec.kind,
      repo_id: spec.repo_id,
      size_mb: spec.size_mb,
      ram_mb: spec.ram_mb,
      cpu_speed: spec.cpu_speed,
      arabic_quality: spec.arabic_quality,
      license: spec.license,
      recommended: spec.recommended,
      supports_whisper_translate: false,
      notes: spec.notes,
      state,
      local_path: cacheInfo.cached ? `browser-cache://transformers-cache/${spec.repo_id}` : null,
      disk_mb: Math.round((cacheInfo.bytes / (1024 * 1024)) * 10) / 10,
      downloaded_bytes: live?.downloaded_bytes ?? cacheInfo.bytes,
      total_bytes: live?.total_bytes ?? spec.size_mb * 1024 * 1024,
      percent: state === "ready" ? 100 : live?.percent ?? 0,
      current_file: live?.current_file ?? (cacheInfo.cached ? `${cacheInfo.fileCount} cached files` : ""),
      error: live?.error ?? cacheInfo.reason ?? null,
    });
  }
  return list;
}
