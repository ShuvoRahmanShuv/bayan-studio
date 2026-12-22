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
} from "./types";
import {
  browserAddGlossaryEntry,
  browserApplyBgToAllSegments,
  browserCancelExport,
  browserCancelJob,
  browserCancelModelDownload,
  browserCreateJob,
  browserCreatePreset,
  browserCreateSampleProject,
  browserCreateVideoExport,
  browserDeleteExport,
  browserDeleteGlossaryEntry,
  browserDeleteJob,
  browserDeleteModel,
  browserDeletePreset,
  browserDeleteSegment,
  browserDownloadSubtitleTrack,
  browserDuplicateJob,
  browserFetchExportEstimate,
  browserFetchGlossary,
  browserFetchHealth,
  browserFetchJob,
  browserFetchModels,
  browserFetchPresets,
  browserFindReplace,
  browserInsertSegment,
  browserListExports,
  browserListJobs,
  browserMergeSegments,
  browserRecoverInterruptedWork,
  browserRenameJob,
  browserRestoreSegments,
  browserRetranslateProjectTarget,
  browserRetranslateSegment,
  browserRetryExport,
  browserRetryJob,
  browserRetryMissingTranslations,
  browserSaveJobStyle,
  browserSaveOrShareExport,
  browserSetOfflineMode,
  browserSplitSegment,
  browserStartModelDownload,
  browserUpdateSegment,
  browserVerifyModel,
  getAiExecutionMode,
  getDeviceCapabilitiesSnapshot,
  getDeviceTier,
  setAiExecutionMode,
  setDeviceTier,
} from "./engine/browserBackend";
import type { AiExecutionMode, DeviceCapabilities, DeviceTier } from "./engine/modelCatalog";
import type { NativePickedMedia } from "./engine/nativeAndroidBridge";

export type RuntimeMode = "browser" | "local_server";

export { getAiExecutionMode, getDeviceCapabilitiesSnapshot, getDeviceTier, setAiExecutionMode, setDeviceTier };
export type { AiExecutionMode, DeviceCapabilities, DeviceTier, NativePickedMedia };

let activeRuntime: RuntimeMode = "browser";
let runtimeDetected = false;
let localServerAvailable = false;

function isLocalLoopbackOrigin(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  const proto = window.location.protocol;
  // Never probe localhost from HTTPS public websites or Capacitor Android WebView
  if (proto !== "http:") return false;
  return host === "127.0.0.1" || host === "localhost";
}

function getElectronApiBase(): string | null {
  const bridge = (window as unknown as { bayanDesktop?: { apiBaseUrl?: string } }).bayanDesktop;
  if (bridge?.apiBaseUrl && typeof bridge.apiBaseUrl === "string") {
    return bridge.apiBaseUrl.replace(/\/+$/, "");
  }
  return null;
}

function apiUrl(path: string): string {
  const electronBase = getElectronApiBase();
  return electronBase ? `${electronBase}${path}` : path;
}

export async function initRuntimeMode(): Promise<RuntimeMode> {
  if (runtimeDetected) return activeRuntime;
  runtimeDetected = true;

  let override: string | null = null;
  try {
    override = localStorage.getItem("bayan_runtime_override");
  } catch {
    override = null;
  }

  const electronBase = getElectronApiBase();
  const canProbeLocal = Boolean(electronBase) || isLocalLoopbackOrigin();

  if (canProbeLocal) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 1400);
      const resp = await fetch(apiUrl("/api/health"), { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (resp.ok) {
        const data = (await resp.json()) as { status?: string };
        if (data?.status === "ok") {
          localServerAvailable = true;
        }
      }
    } catch {
      localServerAvailable = false;
    }
  }

  if (override === "browser") {
    activeRuntime = "browser";
  } else if (override === "local_server" && localServerAvailable) {
    activeRuntime = "local_server";
  } else {
    activeRuntime = localServerAvailable ? "local_server" : "browser";
  }
  return activeRuntime;
}

export function getActiveRuntimeMode(): RuntimeMode {
  return activeRuntime;
}

export function isLocalServerDetected(): boolean {
  return localServerAvailable;
}

export function switchRuntimeMode(mode: RuntimeMode): RuntimeMode {
  if (mode === "local_server" && !localServerAvailable) {
    activeRuntime = "browser";
  } else {
    activeRuntime = mode;
  }
  try {
    localStorage.setItem("bayan_runtime_override", activeRuntime);
  } catch {
    /* ignore */
  }
  return activeRuntime;
}

async function parseError(resp: Response): Promise<string> {
  try {
    const data = (await resp.json()) as { detail?: string };
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
  } catch {
    /* Fall back to status text. */
  }
  return `Request failed (${resp.status} ${resp.statusText})`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  await initRuntimeMode();
  if (activeRuntime === "browser") return browserFetchHealth();
  const resp = await fetch(apiUrl("/api/health"));
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as HealthResponse;
}

export async function setOfflineMode(offlineMode: boolean): Promise<OfflineSettingResponse> {
  if (activeRuntime === "browser") return browserSetOfflineMode(offlineMode);
  const resp = await fetch(apiUrl("/api/settings/offline"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ offline_mode: offlineMode }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as OfflineSettingResponse;
}

export async function setExportDir(exportDir: string): Promise<{ export_dir: string }> {
  if (activeRuntime === "browser") {
    return { export_dir: "Device Downloads Folder (On-Device Export)" };
  }
  const resp = await fetch(apiUrl("/api/settings/export-dir"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ export_dir: exportDir }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as { export_dir: string };
}

export async function fetchModels(): Promise<ModelStatusItem[]> {
  if (activeRuntime === "browser") return browserFetchModels();
  const resp = await fetch(apiUrl("/api/models"));
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ModelStatusItem[];
}

export async function startModelDownload(modelId: string): Promise<ModelStatusItem> {
  if (activeRuntime === "browser") return browserStartModelDownload(modelId);
  const resp = await fetch(apiUrl(`/api/models/${encodeURIComponent(modelId)}/download`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ModelStatusItem;
}

export async function verifyModel(modelId: string): Promise<ModelStatusItem> {
  if (activeRuntime === "browser") return browserVerifyModel(modelId);
  const resp = await fetch(apiUrl(`/api/models/${encodeURIComponent(modelId)}/verify`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ModelStatusItem;
}

export async function cancelModelDownload(modelId: string): Promise<void> {
  if (activeRuntime === "browser") return browserCancelModelDownload(modelId);
}

export async function deleteModel(modelId: string): Promise<void> {
  if (activeRuntime === "browser") return browserDeleteModel(modelId);
  const resp = await fetch(apiUrl(`/api/models/${encodeURIComponent(modelId)}`), {
    method: "DELETE",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function fetchPresets(): Promise<StylePresetItem[]> {
  if (activeRuntime === "browser") return browserFetchPresets();
  const resp = await fetch(apiUrl("/api/presets"));
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as StylePresetItem[];
}

export async function createPreset(body: {
  name: string;
  category: string;
  description: string;
  style: CaptionStyle;
}): Promise<StylePresetItem> {
  if (activeRuntime === "browser") return browserCreatePreset(body);
  const resp = await fetch(apiUrl("/api/presets"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as StylePresetItem;
}

export async function deletePreset(presetId: string): Promise<void> {
  if (activeRuntime === "browser") return browserDeletePreset(presetId);
  const resp = await fetch(apiUrl(`/api/presets/${encodeURIComponent(presetId)}`), { method: "DELETE" });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function fetchGlossary(): Promise<GlossaryEntry[]> {
  if (activeRuntime === "browser") return browserFetchGlossary();
  const resp = await fetch(apiUrl("/api/glossary"));
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as GlossaryEntry[];
}

export async function addGlossaryEntry(body: {
  source_term: string;
  target_term: string;
  source_lang: string;
  target_lang: string;
  aliases: string;
}): Promise<GlossaryEntry> {
  if (activeRuntime === "browser") return browserAddGlossaryEntry(body);
  const resp = await fetch(apiUrl("/api/glossary"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as GlossaryEntry;
}

export async function deleteGlossaryEntry(entryId: number): Promise<void> {
  if (activeRuntime === "browser") return browserDeleteGlossaryEntry(entryId);
  const resp = await fetch(apiUrl(`/api/glossary/${entryId}`), { method: "DELETE" });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function listJobs(query?: string): Promise<JobSummary[]> {
  if (activeRuntime === "browser") return browserListJobs(query);
  const url =
    query && query.trim()
      ? apiUrl(`/api/jobs?q=${encodeURIComponent(query.trim())}`)
      : apiUrl("/api/jobs");
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as JobSummary[];
}

export async function fetchJob(jobId: string): Promise<JobDetail> {
  if (activeRuntime === "browser") return browserFetchJob(jobId);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}`));
  if (!resp.ok) throw new Error(await parseError(resp));
  const detail = (await resp.json()) as JobDetail;
  const electronBase = getElectronApiBase();
  if (electronBase && detail.media_url.startsWith("/")) {
    detail.media_url = `${electronBase}${detail.media_url}`;
  }
  return detail;
}

export interface CreateJobPayload {
  file: File | null;
  nativeMedia?: NativePickedMedia | null;
  asrProvider: string;
  translationProvider: string;
  translationModel: string;
  sourceLanguage: string;
  targetLanguage: string;
  captionMode: string;
  presetId: string;
  whisperModel: string;
  enableDiarization: boolean;
}

export async function createSampleProject(presetId?: string): Promise<JobSummary> {
  return browserCreateSampleProject(presetId);
}

export async function createJob(payload: CreateJobPayload): Promise<JobSummary> {
  if (activeRuntime === "browser") return browserCreateJob(payload);
  if (!payload.file) throw new Error("Local server mode requires a File upload.");
  const form = new FormData();
  form.append("file", payload.file, payload.file.name);
  form.append("asr_provider", payload.asrProvider);
  form.append("translation_provider", payload.translationProvider);
  form.append("translation_model", payload.translationModel);
  form.append("source_language", payload.sourceLanguage);
  form.append("target_language", payload.targetLanguage);
  form.append("caption_mode", payload.captionMode);
  form.append("preset_id", payload.presetId);
  form.append("whisper_model", payload.whisperModel);
  form.append("enable_diarization", String(payload.enableDiarization));

  const resp = await fetch(apiUrl("/api/jobs"), { method: "POST", body: form });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as JobSummary;
}

export async function saveJobStyle(jobId: string, style: CaptionStyle): Promise<CaptionStyle> {
  if (activeRuntime === "browser") return browserSaveJobStyle(jobId, style);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/style`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(style),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as CaptionStyle;
}

export async function applyBgToAllSegments(
  jobId: string,
  bg: CaptionBackgroundStyle,
): Promise<{ style: CaptionStyle; segments: SegmentItem[] }> {
  if (activeRuntime === "browser") return browserApplyBgToAllSegments(jobId, bg);
  const job = await fetchJob(jobId);
  const nextStyle = await saveJobStyle(jobId, { ...job.style, ...bg });
  return { style: nextStyle, segments: job.segments };
}

export async function retranslateProjectTarget(
  jobId: string,
  targetLanguage: string,
): Promise<{ segments: SegmentItem[]; provider: string; model: string }> {
  if (activeRuntime === "browser") {
    const res = await browserRetranslateProjectTarget(jobId, targetLanguage);
    return { segments: res.segments, provider: res.provider, model: res.model };
  }
  await retryJob(jobId, { target_language: targetLanguage });
  const fresh = await fetchJob(jobId);
  return { segments: fresh.segments, provider: fresh.translation_provider, model: fresh.translation_model };
}

export async function updateSegment(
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
  if (activeRuntime === "browser") return browserUpdateSegment(jobId, segmentId, body);
  const resp = await fetch(
    apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments/${segmentId}`),
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as SegmentItem;
}

export async function retranslateSegment(
  jobId: string,
  segmentId: number,
): Promise<{ segment: SegmentItem; provider: string; model: string }> {
  return browserRetranslateSegment(jobId, segmentId);
}

export async function renameJob(jobId: string, newTitle: string): Promise<JobSummary> {
  if (activeRuntime === "browser") return browserRenameJob(jobId, newTitle);
  throw new Error("Project rename is available in Standalone Browser Studio mode.");
}

export async function duplicateJob(jobId: string): Promise<JobSummary> {
  if (activeRuntime === "browser") return browserDuplicateJob(jobId);
  throw new Error("Project duplication is available in Standalone Browser Studio mode.");
}

export async function insertSegment(
  jobId: string,
  body: {
    start_sec: number;
    end_sec: number;
    original_text: string;
    english_text: string;
  },
): Promise<SegmentItem> {
  if (activeRuntime === "browser") return browserInsertSegment(jobId, body);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as SegmentItem;
}

export async function deleteSegment(jobId: string, segmentId: number): Promise<void> {
  if (activeRuntime === "browser") return browserDeleteSegment(jobId, segmentId);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments/${segmentId}`), {
    method: "DELETE",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function splitSegment(
  jobId: string,
  segmentId: number,
  splitAtSec?: number,
): Promise<SegmentItem[]> {
  if (activeRuntime === "browser") return browserSplitSegment(jobId, segmentId, splitAtSec);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments/${segmentId}/split`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ split_at_sec: splitAtSec ?? null }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as SegmentItem[];
}

export async function mergeSegments(
  jobId: string,
  firstId: number,
  secondId: number,
): Promise<SegmentItem[]> {
  if (activeRuntime === "browser") return browserMergeSegments(jobId, firstId, secondId);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments/merge`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ first_segment_id: firstId, second_segment_id: secondId }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as SegmentItem[];
}

export async function findReplaceSegments(
  jobId: string,
  body: {
    find_text: string;
    replace_text: string;
    track: "english" | "original" | "both";
    case_sensitive?: boolean;
  },
): Promise<{ replaced_segments: number; segments: SegmentItem[] }> {
  if (activeRuntime === "browser") return browserFindReplace(jobId, body);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/find-replace`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as { replaced_segments: number; segments: SegmentItem[] };
}

export async function restoreSegmentsSnapshot(
  jobId: string,
  segments: SegmentItem[],
): Promise<SegmentItem[]> {
  if (activeRuntime === "browser") return browserRestoreSegments(jobId, segments);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/segments/restore`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ segments }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as SegmentItem[];
}

export async function cancelJob(jobId: string): Promise<JobSummary> {
  if (activeRuntime === "browser") return browserCancelJob(jobId);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/cancel`), { method: "POST" });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as JobSummary;
}

export async function retryJob(
  jobId: string,
  overrides?: {
    asr_provider?: string;
    translation_provider?: string;
    translation_model?: string;
    source_language?: string;
    target_language?: string;
    whisper_model?: string;
    enable_diarization?: boolean;
  },
): Promise<JobSummary> {
  if (activeRuntime === "browser") return browserRetryJob(jobId, overrides);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/retry`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(overrides ?? {}),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as JobSummary;
}

export async function deleteJob(jobId: string): Promise<void> {
  if (activeRuntime === "browser") return browserDeleteJob(jobId);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}`), { method: "DELETE" });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function fetchExportEstimate(
  jobId: string,
  resolution: string,
): Promise<{ estimated_mb: number; resolution: string }> {
  if (activeRuntime === "browser") return browserFetchExportEstimate(jobId, resolution);
  const resp = await fetch(
    apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/export-estimate?resolution=${encodeURIComponent(resolution)}`),
  );
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as { estimated_mb: number; resolution: string };
}

export async function createVideoExport(
  jobId: string,
  body: {
    resolution: "original" | "1080p" | "720p";
    encoder: "auto" | "qsv" | "cpu";
    quality_mode?: "fast" | "balanced" | "best";
    codec?: "h264" | "hevc";
    burn_in: boolean;
    soft_subtitles: boolean;
    include_speakers: boolean;
    output_dir?: string;
    style: CaptionStyle;
  },
): Promise<ExportRecord> {
  if (activeRuntime === "browser") return browserCreateVideoExport(jobId, body);
  const resp = await fetch(apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/exports`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ExportRecord;
}

export async function listExports(jobId?: string): Promise<ExportRecord[]> {
  if (activeRuntime === "browser") return browserListExports(jobId);
  const url = jobId ? apiUrl(`/api/exports?job_id=${encodeURIComponent(jobId)}`) : apiUrl("/api/exports");
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ExportRecord[];
}

export async function cancelExport(exportId: string): Promise<ExportRecord> {
  if (activeRuntime === "browser") return browserCancelExport(exportId);
  const resp = await fetch(apiUrl(`/api/exports/${encodeURIComponent(exportId)}/cancel`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ExportRecord;
}

export async function recoverInterruptedWork(): Promise<void> {
  if (activeRuntime === "browser") return browserRecoverInterruptedWork();
}

export async function retryMissingTranslations(jobId: string): Promise<{
  recoveredCount: number;
  remainingMissing: number;
}> {
  if (activeRuntime === "browser") {
    const res = await browserRetryMissingTranslations(jobId);
    return { recoveredCount: res.recoveredCount, remainingMissing: res.remainingMissing };
  }
  throw new Error("Targeted missing-translation retry is handled by browser/cloud mode.");
}

export async function retryExport(exportId: string): Promise<ExportRecord> {
  if (activeRuntime === "browser") {
    return browserRetryExport(exportId);
  }
  const resp = await fetch(apiUrl(`/api/exports/${encodeURIComponent(exportId)}/retry`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return (await resp.json()) as ExportRecord;
}

export async function openExportedFile(exportId: string): Promise<void> {
  if (activeRuntime === "browser") {
    await browserSaveOrShareExport(exportId, false);
    return;
  }
  const resp = await fetch(apiUrl(`/api/exports/${encodeURIComponent(exportId)}/open-file`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function openExportedFolder(exportId: string): Promise<void> {
  if (activeRuntime === "browser") {
    await browserSaveOrShareExport(exportId, true);
    return;
  }
  const resp = await fetch(apiUrl(`/api/exports/${encodeURIComponent(exportId)}/open-folder`), {
    method: "POST",
  });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export async function deleteExport(exportId: string): Promise<void> {
  if (activeRuntime === "browser") return browserDeleteExport(exportId);
  const resp = await fetch(apiUrl(`/api/exports/${encodeURIComponent(exportId)}`), { method: "DELETE" });
  if (!resp.ok) throw new Error(await parseError(resp));
}

export function getSubtitleFileUrl(
  jobId: string,
  format: "txt" | "srt" | "vtt" | "ass",
  track: "english" | "original" | "bilingual",
): string {
  const params = new URLSearchParams({ format, track, include_speakers: "true" });
  return apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/export?${params.toString()}`);
}

export async function downloadSubtitleTrack(
  jobId: string,
  format: "txt" | "srt" | "vtt" | "ass",
  track: "english" | "original" | "bilingual",
): Promise<void> {
  if (activeRuntime === "browser") {
    await browserDownloadSubtitleTrack(jobId, format, track);
    return;
  }
  const url = getSubtitleFileUrl(jobId, format, track);
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
