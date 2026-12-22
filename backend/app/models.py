from __future__ import annotations

from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.style_presets import CaptionStyle, StylePresetItem


class JobStatus(str, Enum):
    QUEUED = "queued"
    DOWNLOADING_MODEL = "downloading_model"
    EXTRACTING = "extracting"
    TRANSCRIBING = "transcribing"
    TRANSLATING = "translating"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    FAILED = "failed"


ASRProviderId = Literal["local_whisper", "deepgram", "assemblyai", "openai", "gemini"]
TranslationProviderId = Literal["local_nllb", "whisper_direct", "none", "openai", "gemini"]
ExportFormat = Literal["txt", "srt", "vtt", "ass"]
ExportTrack = Literal["english", "original", "bilingual"]
VideoResolution = Literal["original", "1080p", "720p"]
VideoEncoderChoice = Literal["auto", "qsv", "cpu"]


class ProviderStatus(BaseModel):
    id: str
    name: str
    kind: Literal["asr", "translation"]
    offline: bool
    configured: bool
    supports_diarization: bool = False
    note: str


class LanguageOption(BaseModel):
    code: str
    name: str
    native_name: str
    rtl: bool


class WhisperModelOption(BaseModel):
    id: str
    label: str
    size_hint: str


class ModelStatusItem(BaseModel):
    id: str
    short_id: str
    name: str
    kind: Literal["asr", "translation"]
    repo_id: str
    size_mb: int
    ram_mb: int
    cpu_speed: str
    arabic_quality: str
    license: str
    recommended: bool
    supports_whisper_translate: bool
    notes: str
    state: Literal["not_downloaded", "downloading", "ready", "corrupted", "error"]
    local_path: str | None = None
    disk_mb: float = 0.0
    downloaded_bytes: int = 0
    total_bytes: int = 0
    percent: int = 0
    current_file: str = ""
    error: str | None = None


class OfflineSettingRequest(BaseModel):
    offline_mode: bool


class OfflineSettingResponse(BaseModel):
    offline_mode: bool
    privacy_notice: str


class OutputDirRequest(BaseModel):
    export_dir: str = Field(min_length=1, max_length=500)


class OutputDirResponse(BaseModel):
    export_dir: str


class GlossaryEntryModel(BaseModel):
    id: int
    source_term: str
    target_term: str
    source_lang: str = "ar"
    target_lang: str = "en"
    aliases: str = ""


class GlossaryCreateRequest(BaseModel):
    source_term: str = Field(min_length=1, max_length=200)
    target_term: str = Field(min_length=1, max_length=200)
    source_lang: str = Field(default="ar", max_length=16)
    target_lang: str = Field(default="en", max_length=16)
    aliases: str = Field(default="", max_length=600)


class PresetCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    category: str = Field(default="Custom", max_length=50)
    description: str = Field(default="", max_length=240)
    style: CaptionStyle


class ExportCreateRequest(BaseModel):
    resolution: VideoResolution = "original"
    encoder: VideoEncoderChoice = "auto"
    quality_mode: Literal["fast", "balanced", "best"] = "balanced"
    codec: Literal["h264", "hevc"] = "h264"
    burn_in: bool = True
    soft_subtitles: bool = False
    include_speakers: bool = False
    output_dir: str | None = None
    style: CaptionStyle | None = None


class ExportRecord(BaseModel):
    id: str
    job_id: str
    job_filename: str = ""
    status: Literal["queued", "rendering", "completed", "cancelled", "failed"]
    progress: int = Field(default=0, ge=0, le=100)
    stage_message: str = ""
    resolution: str = "original"
    encoder_requested: str = "auto"
    encoder_used: str = ""
    caption_mode: str = "translated"
    burn_in: bool = True
    soft_subtitles: bool = False
    output_path: str
    output_filename: str
    download_url: str
    file_size_bytes: int = 0
    duration_sec: float | None = None
    error_message: str | None = None
    created_at: str
    updated_at: str


class HealthResponse(BaseModel):
    status: Literal["ok"]
    offline_mode: bool
    cloud_extensions_enabled: bool
    models_dir: str
    default_export_dir: str
    ffmpeg_available: bool
    ffprobe_available: bool
    available_encoders: dict[str, bool] = Field(default_factory=dict)
    max_upload_mb: int
    default_whisper_model: str
    default_translation_model: str
    asr_providers: list[ProviderStatus]
    translation_providers: list[ProviderStatus]
    languages: list[LanguageOption]
    target_languages: list[LanguageOption]
    whisper_models: list[WhisperModelOption]
    translation_models: list[WhisperModelOption]
    fonts: list[dict[str, str]]
    presets: list[StylePresetItem]
    models: list[ModelStatusItem]


class SegmentModel(BaseModel):
    id: int
    job_id: str
    seq: int
    start_sec: float
    end_sec: float
    speaker: str | None = None
    original_text: str
    english_text: str
    confidence: float | None = None
    cps: float = 0.0
    uncertain: bool = False
    uncertainty_reason: str | None = None
    edited: bool = False
    words: list[dict[str, Any]] = Field(default_factory=list)


class SegmentUpdateRequest(BaseModel):
    original_text: str | None = Field(default=None, max_length=10000)
    english_text: str | None = Field(default=None, max_length=10000)
    speaker: str | None = Field(default=None, max_length=80)
    start_sec: float | None = Field(default=None, ge=0.0)
    end_sec: float | None = Field(default=None, ge=0.0)


class SegmentCreateRequest(BaseModel):
    start_sec: float = Field(ge=0.0)
    end_sec: float = Field(ge=0.05)
    original_text: str = Field(default="", max_length=10000)
    english_text: str = Field(default="", max_length=10000)
    speaker: str | None = Field(default=None, max_length=80)


class SegmentSplitRequest(BaseModel):
    split_at_sec: float | None = Field(default=None, ge=0.0)


class SegmentMergeRequest(BaseModel):
    first_segment_id: int
    second_segment_id: int


class FindReplaceRequest(BaseModel):
    find_text: str = Field(min_length=1, max_length=500)
    replace_text: str = Field(default="", max_length=500)
    track: Literal["english", "original", "both"] = "english"
    case_sensitive: bool = False


class SegmentsRestoreRequest(BaseModel):
    segments: list[dict[str, Any]]


class RetryRequest(BaseModel):
    asr_provider: ASRProviderId | None = None
    translation_provider: TranslationProviderId | None = None
    translation_model: str | None = None
    source_language: str | None = None
    target_language: str | None = None
    whisper_model: str | None = None
    enable_diarization: bool | None = None


class JobSummary(BaseModel):
    id: str
    filename: str
    media_kind: Literal["audio", "video"]
    file_size_bytes: int
    duration_sec: float | None = None
    video_width: int | None = None
    video_height: int | None = None
    video_fps: float | None = None
    status: JobStatus
    stage_message: str
    progress: int = Field(ge=0, le=100)
    asr_provider: str
    translation_provider: str
    translation_model: str = "nllb-200-600m-int8"
    whisper_model: str
    source_language: str
    target_language: str = "en"
    detected_language: str | None = None
    detected_language_probability: float | None = None
    is_rtl: bool = False
    target_is_rtl: bool = False
    enable_diarization: bool = False
    chunk_count: int = 1
    segment_count: int = 0
    uncertain_count: int = 0
    export_count: int = 0
    error_message: str | None = None
    created_at: str
    updated_at: str


class JobDetail(JobSummary):
    media_url: str
    style: CaptionStyle = Field(default_factory=CaptionStyle)
    segments: list[SegmentModel] = Field(default_factory=list)
    exports: list[ExportRecord] = Field(default_factory=list)
