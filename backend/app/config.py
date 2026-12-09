from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

from app.model_manager import ASR_BY_SHORT_ID, MODEL_REGISTRY, TRANSLATION_BY_ID

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = Path(__file__).resolve().parents[1]

# Load optional .env files without overriding explicit process environment variables.
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(BACKEND_ROOT / ".env", override=False)

RTL_LANGUAGE_CODES: frozenset[str] = frozenset({"ar", "fa", "ur", "he", "ps", "sd", "yi"})

SUPPORTED_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".wav",
        ".mp3",
        ".m4a",
        ".aac",
        ".flac",
        ".ogg",
        ".opus",
        ".mp4",
        ".mov",
        ".webm",
        ".mkv",
    }
)

SUPPORTED_LANGUAGES: list[dict[str, object]] = [
    {"code": "auto", "name": "Auto-detect", "native_name": "Automatic", "rtl": False},
    {"code": "ar", "name": "Arabic (MSA)", "native_name": "العربية الفصحى", "rtl": True},
    {"code": "ar-eg", "name": "Arabic (Egyptian)", "native_name": "العربية المصرية", "rtl": True},
    {"code": "ar-gulf", "name": "Arabic (Gulf / Najdi)", "native_name": "العربية الخليجية", "rtl": True},
    {"code": "ar-lev", "name": "Arabic (Levantine)", "native_name": "العربية الشامية", "rtl": True},
    {"code": "ar-ma", "name": "Arabic (Moroccan)", "native_name": "العربية المغربية", "rtl": True},
    {"code": "ur", "name": "Urdu", "native_name": "اردو", "rtl": True},
    {"code": "fa", "name": "Persian (Farsi)", "native_name": "فارسی", "rtl": True},
    {"code": "bn", "name": "Bengali", "native_name": "বাংলা", "rtl": False},
    {"code": "tr", "name": "Turkish", "native_name": "Türkçe", "rtl": False},
    {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "rtl": False},
    {"code": "id", "name": "Indonesian", "native_name": "Bahasa Indonesia", "rtl": False},
    {"code": "en", "name": "English", "native_name": "English", "rtl": False},
    {"code": "fr", "name": "French", "native_name": "Français", "rtl": False},
    {"code": "es", "name": "Spanish", "native_name": "Español", "rtl": False},
]

SUPPORTED_LANGUAGE_CODES: frozenset[str] = frozenset(
    str(item["code"]) for item in SUPPORTED_LANGUAGES
)

TARGET_LANGUAGES: list[dict[str, object]] = [
    {"code": "en", "name": "English", "native_name": "English", "rtl": False},
    {"code": "ar", "name": "Arabic (MSA)", "native_name": "العربية", "rtl": True},
    {"code": "ur", "name": "Urdu", "native_name": "اردو", "rtl": True},
    {"code": "fa", "name": "Persian (Farsi)", "native_name": "فارسی", "rtl": True},
    {"code": "bn", "name": "Bengali", "native_name": "বাংলা", "rtl": False},
    {"code": "tr", "name": "Turkish", "native_name": "Türkçe", "rtl": False},
    {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "rtl": False},
    {"code": "id", "name": "Indonesian", "native_name": "Bahasa Indonesia", "rtl": False},
    {"code": "fr", "name": "French", "native_name": "Français", "rtl": False},
    {"code": "es", "name": "Spanish", "native_name": "Español", "rtl": False},
]

TARGET_LANGUAGE_CODES: frozenset[str] = frozenset(str(item["code"]) for item in TARGET_LANGUAGES)

WHISPER_MODELS: list[dict[str, str]] = [
    {
        "id": spec.short_id,
        "label": f"{spec.name} — {spec.arabic_quality}",
        "size_hint": f"~{spec.size_mb} MB",
    }
    for spec in MODEL_REGISTRY
    if spec.kind == "asr"
]

TRANSLATION_MODELS: list[dict[str, str]] = [
    {
        "id": spec.id,
        "label": f"{spec.name} — {spec.arabic_quality}",
        "size_hint": f"~{spec.size_mb} MB",
    }
    for spec in MODEL_REGISTRY
    if spec.kind == "translation"
]

VALID_WHISPER_MODEL_IDS: frozenset[str] = frozenset(ASR_BY_SHORT_ID.keys())
VALID_TRANSLATION_MODEL_IDS: frozenset[str] = frozenset(TRANSLATION_BY_ID.keys())


def _parse_bool(raw: str | None, default: bool = False) -> bool:
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    host: str
    port: int
    cors_origins: list[str]
    data_dir: Path
    uploads_dir: Path
    work_dir: Path
    models_dir: Path
    exports_dir: Path
    db_path: Path
    frontend_dist_dir: Path
    default_whisper_model: str
    default_translation_model: str
    whisper_device: str
    whisper_compute_type: str
    strict_offline_default: bool
    enable_cloud_extensions: bool
    max_upload_mb: int
    chunk_duration_seconds: int
    chunk_overlap_seconds: int
    assemblyai_api_key: str
    deepgram_api_key: str
    openai_api_key: str
    openai_asr_model: str
    openai_translate_model: str
    gemini_api_key: str
    gemini_model: str

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self.models_dir.mkdir(parents=True, exist_ok=True)
        self.exports_dir.mkdir(parents=True, exist_ok=True)


def load_settings(
    data_dir_override: Path | None = None,
    models_dir_override: Path | None = None,
) -> Settings:
    raw_data_dir = (
        data_dir_override
        if data_dir_override is not None
        else Path(os.getenv("BAYAN_DATA_DIR", str(BACKEND_ROOT / "data")))
    )
    raw_models_dir = (
        models_dir_override
        if models_dir_override is not None
        else Path(os.getenv("BAYAN_MODELS_DIR", str(PROJECT_ROOT / "models")))
    )
    cors_raw = os.getenv(
        "CORS_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8000,http://localhost:8000",
    )
    cors_origins = [origin.strip() for origin in cors_raw.split(",") if origin.strip()]

    default_model = os.getenv("DEFAULT_WHISPER_MODEL", "large-v3-turbo").strip()
    if default_model not in VALID_WHISPER_MODEL_IDS:
        default_model = "large-v3-turbo"

    default_tr_model = os.getenv("DEFAULT_TRANSLATION_MODEL", "nllb-200-600m-int8").strip()
    if default_tr_model not in VALID_TRANSLATION_MODEL_IDS:
        default_tr_model = "nllb-200-600m-int8"

    chunk_duration = max(15, int(os.getenv("CHUNK_DURATION_SECONDS", "45")))
    chunk_overlap = max(0, min(chunk_duration // 4, int(os.getenv("CHUNK_OVERLAP_SECONDS", "2"))))

    return Settings(
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        cors_origins=cors_origins,
        data_dir=raw_data_dir,
        uploads_dir=raw_data_dir / "uploads",
        work_dir=raw_data_dir / "work",
        models_dir=raw_models_dir,
        exports_dir=Path(os.getenv("BAYAN_EXPORTS_DIR", str(PROJECT_ROOT / "exports"))),
        db_path=raw_data_dir / "bayan_studio.sqlite3",
        frontend_dist_dir=PROJECT_ROOT / "frontend" / "dist",
        default_whisper_model=default_model,
        default_translation_model=default_tr_model,
        whisper_device=os.getenv("WHISPER_DEVICE", "cpu").strip() or "cpu",
        whisper_compute_type=os.getenv("WHISPER_COMPUTE_TYPE", "int8").strip() or "int8",
        strict_offline_default=_parse_bool(os.getenv("BAYAN_OFFLINE_MODE"), default=False),
        enable_cloud_extensions=_parse_bool(os.getenv("ENABLE_CLOUD_EXTENSIONS"), default=False),
        max_upload_mb=max(5, int(os.getenv("MAX_UPLOAD_MB", "250"))),
        chunk_duration_seconds=chunk_duration,
        chunk_overlap_seconds=chunk_overlap,
        assemblyai_api_key=os.getenv("ASSEMBLYAI_API_KEY", "").strip(),
        deepgram_api_key=os.getenv("DEEPGRAM_API_KEY", "").strip(),
        openai_api_key=os.getenv("OPENAI_API_KEY", "").strip(),
        openai_asr_model=os.getenv("OPENAI_ASR_MODEL", "whisper-1").strip() or "whisper-1",
        openai_translate_model=os.getenv("OPENAI_TRANSLATE_MODEL", "gpt-4o-mini").strip()
        or "gpt-4o-mini",
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
    )
