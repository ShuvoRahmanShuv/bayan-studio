export type JobStatus =
  | "queued"
  | "downloading_model"
  | "extracting"
  | "transcribing"
  | "translating"
  | "completed"
  | "cancelled"
  | "failed";

export type ModelState = "not_downloaded" | "downloading" | "ready" | "corrupted" | "error";
export type CaptionMode = "translated" | "original" | "bilingual";
export type CaptionAlignment = "bottom" | "middle" | "top";
export type CaptionAnimation = "none" | "fade" | "pop" | "karaoke";
export type ExportStatus = "queued" | "rendering" | "completed" | "cancelled" | "failed";

export interface ProviderStatus {
  id: string;
  name: string;
  kind: "asr" | "translation";
  offline: boolean;
  configured: boolean;
  supports_diarization: boolean;
  note: string;
}

export interface LanguageOption {
  code: string;
  name: string;
  native_name: string;
  rtl: boolean;
}

export interface ModelOption {
  id: string;
  label: string;
  size_hint: string;
}

export interface FontOption {
  id: string;
  label: string;
}

export interface CaptionStyle {
  preset_id: string;
  caption_mode: CaptionMode;
  font_family: string;
  font_size: number;
  font_weight: "normal" | "bold";
  text_color: string;
  highlight_color: string;
  secondary_color: string;
  bg_color: string;
  bg_opacity: number;
  outline_color: string;
  outline_width: number;
  shadow_depth: number;
  alignment: CaptionAlignment;
  position_y_pct: number;
  line_spacing: number;
  max_lines: number;
  max_width_pct: number;
  active_word_highlight: boolean;
  animation: CaptionAnimation;
}

export interface StylePresetItem {
  id: string;
  name: string;
  category: string;
  description: string;
  builtin: boolean;
  style: CaptionStyle;
}

export interface GlossaryEntry {
  id: number;
  source_term: string;
  target_term: string;
  source_lang: string;
  target_lang: string;
  aliases: string;
}

export interface ModelStatusItem {
  id: string;
  short_id: string;
  name: string;
  kind: "asr" | "translation";
  repo_id: string;
  size_mb: number;
  ram_mb: number;
  cpu_speed: string;
  arabic_quality: string;
  license: string;
  recommended: boolean;
  supports_whisper_translate: boolean;
  notes: string;
  state: ModelState;
  local_path: string | null;
  disk_mb: number;
  downloaded_bytes: number;
  total_bytes: number;
  percent: number;
  current_file: string;
  error: string | null;
}

export interface ExportRecord {
  id: string;
  job_id: string;
  job_filename: string;
  status: ExportStatus;
  progress: number;
  stage_message: string;
  resolution: string;
  encoder_requested: string;
  encoder_used: string;
  caption_mode: string;
  burn_in: boolean;
  soft_subtitles: boolean;
  output_path: string;
  output_filename: string;
  download_url: string;
  native_file_path?: string | null;
  file_size_bytes: number;
  duration_sec: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface OfflineSettingResponse {
  offline_mode: boolean;
  privacy_notice: string;
}

export interface HealthResponse {
  status: "ok";
  offline_mode: boolean;
  cloud_extensions_enabled: boolean;
  ai_mode?: "cloud_ai" | "local_ai";
  cloud_gateway_status?: "ok" | "quota_exhausted" | "unreachable";
  cloud_user_status?:
    | "cloud_ai_ready"
    | "cloud_ai_processing"
    | "alternative_provider_active"
    | "temporary_provider_unavailable"
    | "daily_free_capacity_exhausted"
    | "retry_later";
  cloud_user_message?: string;
  cloud_database_connected?: boolean;
  cloud_quota_pct?: number;
  cloud_resets_at_utc?: string;
  native_android_media?: boolean;
  models_dir: string;
  default_export_dir: string;
  ffmpeg_available: boolean;
  ffprobe_available: boolean;
  available_encoders: Record<string, boolean>;
  max_upload_mb: number;
  default_whisper_model: string;
  default_translation_model: string;
  asr_providers: ProviderStatus[];
  translation_providers: ProviderStatus[];
  languages: LanguageOption[];
  target_languages: LanguageOption[];
  whisper_models: ModelOption[];
  translation_models: ModelOption[];
  fonts: FontOption[];
  presets: StylePresetItem[];
  models: ModelStatusItem[];
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
  prob?: number | null;
}

export interface SegmentItem {
  id: number;
  job_id: string;
  seq: number;
  start_sec: number;
  end_sec: number;
  speaker: string | null;
  original_text: string;
  english_text: string;
  confidence: number | null;
  cps: number;
  uncertain: boolean;
  uncertainty_reason: string | null;
  edited: boolean;
  words: WordTiming[];
}

export interface JobSummary {
  id: string;
  filename: string;
  media_kind: "audio" | "video";
  file_size_bytes: number;
  duration_sec: number | null;
  video_width: number | null;
  video_height: number | null;
  video_fps: number | null;
  status: JobStatus;
  stage_message: string;
  progress: number;
  asr_provider: string;
  translation_provider: string;
  translation_model: string;
  whisper_model: string;
  source_language: string;
  target_language: string;
  detected_language: string | null;
  detected_language_probability: number | null;
  is_rtl: boolean;
  target_is_rtl: boolean;
  enable_diarization: boolean;
  chunk_count: number;
  segment_count: number;
  uncertain_count: number;
  export_count: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  native_uri?: string | null;
  native_preview_url?: string | null;
}

export interface JobDetail extends JobSummary {
  media_url: string;
  style: CaptionStyle;
  segments: SegmentItem[];
  exports: ExportRecord[];
}
