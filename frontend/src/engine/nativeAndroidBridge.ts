/**
 * Bayan Studio v5.2 — Native Android Media Bridge (Capacitor BayanMediaPlugin)
 *
 * Keeps large video files completely out of WebView JS RAM on 3 GB–6 GB Android phones:
 * - Native Photo Picker / ContentResolver URI streaming
 * - Native MediaExtractor / MediaCodec chunked audio extraction to cache disk
 * - Direct native HTTPS chunk upload to Bayan Studio Cloudflare Worker (0 bytes in JS heap)
 * - Native AndroidX Media3 Transformer hardware-accelerated MP4 export with HarfBuzz RTL overlays
 * - Native Share Sheet + temp file cleanup
 */
import type { CaptionStyle, ExportCodec, ExportQualityMode, SegmentItem } from "../types";

export interface NativeDeviceMemoryInfo {
  totalRamMb: number;
  availableRamMb: number;
  lowMemory: boolean;
  isLowRamTier: boolean;
  recommendedMaxResolution: "720p" | "1080p";
  hardwareAvcEncoder: string | null;
  sdkInt: number;
}

export interface NativePickedMedia {
  uri: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  previewUrl: string;
}

export interface NativeAudioChunk {
  index: number;
  filePath: string;
  mimeType: string;
  offsetSec: number;
  durationSec: number;
  sizeBytes: number;
}

export interface NativeExportResult {
  filePath: string;
  contentUri: string;
  filename: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  encoderUsed: string;
}

interface BayanMediaPluginContract {
  getDeviceMemoryInfo(): Promise<NativeDeviceMemoryInfo>;
  pickMediaFile(): Promise<NativePickedMedia>;
  extractAudioChunks(opts: {
    uri: string;
    chunkDurationSec?: number;
  }): Promise<{ chunks: NativeAudioChunk[]; totalDurationSec: number; extractorUsed: string }>;
  uploadAudioChunk(opts: {
    filePath: string;
    mimeType: string;
    endpointUrl: string;
    sessionId: string;
    jobId: string;
    chunkIndex: number;
    sourceLanguage: string;
    targetLanguage: string;
    offsetSec: number;
    durationSec: number;
    glossaryJson?: string;
    extraHeaders?: Record<string, string>;
  }): Promise<{ statusCode: number; bodyText: string }>;
  exportSubtitledVideo(opts: {
    exportId: string;
    sourceUri: string;
    outputFilename: string;
    segmentsJson: string;
    styleJson: string;
    sourceLanguage: string;
    targetLanguage: string;
    resolution: "original" | "1080p" | "720p";
    qualityMode?: ExportQualityMode;
    codec?: ExportCodec;
    burnIn: boolean;
    includeSpeakers: boolean;
  }): Promise<NativeExportResult>;
  cancelNativeExport(opts: { exportId: string }): Promise<void>;
  shareNativeFile(opts: { filePath: string; title?: string }): Promise<void>;
  cleanupTempFiles(): Promise<{ deletedCount: number; freedBytes: number }>;
  addListener(
    eventName: "exportProgress" | "extractProgress",
    listenerFunc: (data: { exportId?: string; progress: number; stage: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      BayanMedia?: BayanMediaPluginContract;
    };
    convertFileSrc?: (path: string) => string;
  };
}

function getCap(): CapacitorWindow["Capacitor"] | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as CapacitorWindow).Capacitor;
}

export function isCapacitorAndroid(): boolean {
  const cap = getCap();
  return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === "android");
}

export function getBayanMediaPlugin(): BayanMediaPluginContract | null {
  const cap = getCap();
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.BayanMedia ?? null;
}

export function isNativeAndroidMediaAvailable(): boolean {
  return Boolean(getBayanMediaPlugin());
}

export async function nativeGetDeviceMemoryInfo(): Promise<NativeDeviceMemoryInfo | null> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getDeviceMemoryInfo();
  } catch {
    return null;
  }
}

export async function nativePickMediaFile(): Promise<NativePickedMedia | null> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) return null;
  const res = await plugin.pickMediaFile();
  const cap = getCap();
  if (res.previewUrl && !res.previewUrl.startsWith("http") && !res.previewUrl.startsWith("content:") && cap?.convertFileSrc) {
    res.previewUrl = cap.convertFileSrc(res.previewUrl);
  }
  return res;
}

export async function nativeExtractAudioChunks(
  uri: string,
  chunkDurationSec = 26,
): Promise<{ chunks: NativeAudioChunk[]; totalDurationSec: number; extractorUsed: string }> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) throw new Error("Native Android audio extractor unavailable");
  return plugin.extractAudioChunks({ uri, chunkDurationSec });
}

export async function nativeUploadAudioChunk(opts: {
  filePath: string;
  mimeType: string;
  endpointUrl: string;
  sessionId: string;
  jobId: string;
  chunkIndex: number;
  sourceLanguage: string;
  targetLanguage: string;
  offsetSec: number;
  durationSec: number;
  glossaryJson?: string;
  extraHeaders?: Record<string, string>;
}): Promise<{ statusCode: number; bodyText: string }> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) throw new Error("Native Android uploader unavailable");
  return plugin.uploadAudioChunk(opts);
}

export async function nativeExportSubtitledVideo(opts: {
  exportId: string;
  sourceUri: string;
  outputFilename: string;
  segments: SegmentItem[];
  style: CaptionStyle;
  sourceLanguage: string;
  targetLanguage: string;
  resolution: "original" | "1080p" | "720p";
  qualityMode?: ExportQualityMode;
  codec?: ExportCodec;
  burnIn: boolean;
  includeSpeakers: boolean;
  onProgress: (pct: number, stage: string) => void;
}): Promise<NativeExportResult> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) throw new Error("Native Android Media3 exporter unavailable");

  let handle: { remove: () => Promise<void> } | null = null;
  try {
    handle = await plugin.addListener("exportProgress", (ev) => {
      if (!ev.exportId || ev.exportId === opts.exportId) {
        opts.onProgress(ev.progress, ev.stage);
      }
    });
    return await plugin.exportSubtitledVideo({
      exportId: opts.exportId,
      sourceUri: opts.sourceUri,
      outputFilename: opts.outputFilename,
      segmentsJson: JSON.stringify(opts.segments),
      styleJson: JSON.stringify(opts.style),
      sourceLanguage: opts.sourceLanguage,
      targetLanguage: opts.targetLanguage,
      resolution: opts.resolution,
      qualityMode: opts.qualityMode ?? "balanced",
      codec: opts.codec ?? "h264",
      burnIn: opts.burnIn,
      includeSpeakers: opts.includeSpeakers,
    });
  } finally {
    if (handle) {
      await handle.remove().catch(() => undefined);
    }
  }
}

export async function nativeCancelExport(exportId: string): Promise<void> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) return;
  await plugin.cancelNativeExport({ exportId }).catch(() => undefined);
}

export async function nativeShareExport(filePath: string, title = "Bayan Studio — Translated Video"): Promise<void> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) throw new Error("Native Android Share unavailable");
  await plugin.shareNativeFile({ filePath, title });
}

export async function nativeCleanupTempFiles(): Promise<void> {
  const plugin = getBayanMediaPlugin();
  if (!plugin) return;
  await plugin.cleanupTempFiles().catch(() => undefined);
}
