from __future__ import annotations

import asyncio
import mimetypes
import re
import shutil
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.ass_renderer import generate_ass_document
from app.audio import MediaValidationError, check_ffmpeg_tools, probe_media
from app.config import (
    SUPPORTED_EXTENSIONS,
    SUPPORTED_LANGUAGES,
    TARGET_LANGUAGES,
    TRANSLATION_MODELS,
    WHISPER_MODELS,
    Settings,
    load_settings,
)
from app.exporter import export_segments
from app.formatter import strip_bidi_controls
from app.models import (
    ExportCreateRequest,
    ExportFormat,
    ExportRecord,
    ExportTrack,
    FindReplaceRequest,
    GlossaryCreateRequest,
    GlossaryEntryModel,
    HealthResponse,
    JobDetail,
    JobStatus,
    JobSummary,
    LanguageOption,
    ModelStatusItem,
    OfflineSettingRequest,
    OfflineSettingResponse,
    OutputDirRequest,
    OutputDirResponse,
    PresetCreateRequest,
    RetryRequest,
    SegmentCreateRequest,
    SegmentMergeRequest,
    SegmentModel,
    SegmentSplitRequest,
    SegmentsRestoreRequest,
    SegmentUpdateRequest,
    WhisperModelOption,
)
from app.pipeline import JobOrchestrator
from app.storage import JobRepository
from app.style_presets import (
    AVAILABLE_FONT_FAMILIES,
    BUILTIN_PRESET_MAP,
    CaptionStyle,
    StylePresetItem,
)
from app.video_exporter import (
    VideoExportManager,
    estimate_export_size_mb,
    open_in_file_explorer,
    open_in_os_player,
)

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _sanitize_filename(name: str) -> str:
    base = Path(name or "video.mp4").name
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return cleaned or "video.mp4"


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or load_settings()
    cfg.ensure_directories()
    repo = JobRepository(cfg.db_path)
    orchestrator = JobOrchestrator(cfg, repo)
    video_exporter = VideoExportManager(cfg, repo)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        repo.mark_interrupted_jobs_failed()
        yield
        await video_exporter.shutdown()
        await orchestrator.shutdown()

    app = FastAPI(
        title="Bayan Studio v3 — Local AI Video Captioning & Subtitle Translation Studio",
        version="9.0.0",
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.repo = repo
    app.state.orchestrator = orchestrator
    app.state.video_exporter = video_exporter

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept", "X-Bayan-Requested-With"],
    )

    @app.middleware("http")
    async def loopback_host_guard(request: Request, call_next):
        """Block DNS-rebinding requests targeting the local loopback FastAPI sidecar."""
        host_raw = (request.headers.get("host") or "").strip().lower()
        host_only = host_raw.split(":")[0]
        if host_only and host_only not in {"127.0.0.1", "localhost", "testserver"}:
            return JSONResponse(status_code=403, content={"detail": "Forbidden Host header."})
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        return resp

    @app.get("/api/health", response_model=HealthResponse)
    async def get_health() -> HealthResponse:
        ffmpeg_ok, ffprobe_ok = check_ffmpeg_tools()
        models = [ModelStatusItem(**m) for m in orchestrator.model_manager.list_models()]
        offline_now = orchestrator.is_offline_mode()
        default_asr = (
            orchestrator.model_manager.get_best_cached_asr_short_id()
            if offline_now
            else cfg.default_whisper_model
        )
        return HealthResponse(
            status="ok",
            offline_mode=offline_now,
            cloud_extensions_enabled=cfg.enable_cloud_extensions,
            models_dir=str(cfg.models_dir),
            default_export_dir=str(video_exporter.default_output_dir()),
            ffmpeg_available=ffmpeg_ok,
            ffprobe_available=ffprobe_ok,
            available_encoders=video_exporter.encoders,
            max_upload_mb=cfg.max_upload_mb,
            default_whisper_model=default_asr,
            default_translation_model=cfg.default_translation_model,
            asr_providers=orchestrator.get_asr_provider_statuses(),
            translation_providers=orchestrator.get_translation_provider_statuses(),
            languages=[LanguageOption(**lang) for lang in SUPPORTED_LANGUAGES],
            target_languages=[LanguageOption(**lang) for lang in TARGET_LANGUAGES],
            whisper_models=[WhisperModelOption(**m) for m in WHISPER_MODELS],
            translation_models=[WhisperModelOption(**m) for m in TRANSLATION_MODELS],
            fonts=AVAILABLE_FONT_FAMILIES,
            presets=repo.list_all_presets(),
            models=models,
        )

    # --- Settings (Offline Lock & Output Folder) ---

    @app.get("/api/settings/offline", response_model=OfflineSettingResponse)
    async def get_offline_setting() -> OfflineSettingResponse:
        enabled = orchestrator.is_offline_mode()
        return OfflineSettingResponse(
            offline_mode=enabled,
            privacy_notice=(
                "Strict Offline Mode ON: zero network requests allowed; only cached local models run."
                if enabled
                else "Local AI Mode: videos stay 100% on your PC. Internet is used only when downloading open-source model weights."
            ),
        )

    @app.post("/api/settings/offline", response_model=OfflineSettingResponse)
    async def set_offline_setting(payload: OfflineSettingRequest) -> OfflineSettingResponse:
        enabled = orchestrator.set_offline_mode(payload.offline_mode)
        return OfflineSettingResponse(
            offline_mode=enabled,
            privacy_notice=(
                "Strict Offline Mode ON: zero network requests allowed; only cached local models run."
                if enabled
                else "Local AI Mode: videos stay 100% on your PC. Internet is used only when downloading open-source model weights."
            ),
        )

    @app.get("/api/settings/export-dir", response_model=OutputDirResponse)
    async def get_export_dir() -> OutputDirResponse:
        return OutputDirResponse(export_dir=str(video_exporter.default_output_dir()))

    @app.post("/api/settings/export-dir", response_model=OutputDirResponse)
    async def set_export_dir(payload: OutputDirRequest) -> OutputDirResponse:
        try:
            saved = video_exporter.set_output_dir(payload.export_dir)
        except (OSError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=f"Invalid output folder: {exc}") from exc
        return OutputDirResponse(export_dir=str(saved))

    # --- Local Model Manager ---

    @app.get("/api/models", response_model=list[ModelStatusItem])
    async def list_models() -> list[ModelStatusItem]:
        return [ModelStatusItem(**m) for m in orchestrator.model_manager.list_models()]

    @app.post("/api/models/{model_id}/download", response_model=ModelStatusItem)
    async def download_model(model_id: str) -> ModelStatusItem:
        if orchestrator.is_offline_mode():
            raise HTTPException(
                status_code=400,
                detail="Strict Offline Mode is enabled. Turn off Offline Lock temporarily to download model weights.",
            )
        try:
            status = orchestrator.model_manager.start_download_async(model_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return ModelStatusItem(**status)

    @app.post("/api/models/{model_id}/verify", response_model=ModelStatusItem)
    async def verify_model(model_id: str) -> ModelStatusItem:
        try:
            status = await asyncio.to_thread(
                orchestrator.model_manager.get_model_status,
                model_id,
                verify_sha256=True,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return ModelStatusItem(**status)

    @app.delete("/api/models/{model_id}")
    async def delete_model(model_id: str) -> dict[str, object]:
        try:
            deleted = await asyncio.to_thread(orchestrator.delete_cached_model, model_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"model_id": model_id, "deleted": deleted}

    # --- Style Presets & Custom Glossary ---

    @app.get("/api/presets", response_model=list[StylePresetItem])
    async def list_presets() -> list[StylePresetItem]:
        return repo.list_all_presets()

    @app.post("/api/presets", response_model=StylePresetItem, status_code=201)
    async def create_preset(payload: PresetCreateRequest) -> StylePresetItem:
        return repo.create_custom_preset(
            name=payload.name,
            category=payload.category,
            description=payload.description,
            style=payload.style,
        )

    @app.delete("/api/presets/{preset_id}")
    async def delete_preset(preset_id: str) -> dict[str, object]:
        if preset_id in BUILTIN_PRESET_MAP:
            raise HTTPException(status_code=400, detail="Built-in presets cannot be deleted.")
        deleted = repo.delete_custom_preset(preset_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Preset not found.")
        return {"deleted": preset_id}

    @app.get("/api/glossary", response_model=list[GlossaryEntryModel])
    async def list_glossary() -> list[GlossaryEntryModel]:
        return repo.list_glossary()

    @app.post("/api/glossary", response_model=GlossaryEntryModel, status_code=201)
    async def add_glossary(payload: GlossaryCreateRequest) -> GlossaryEntryModel:
        return repo.add_glossary_entry(
            source_term=payload.source_term,
            target_term=payload.target_term,
            source_lang=payload.source_lang,
            target_lang=payload.target_lang,
            aliases=payload.aliases,
        )

    @app.delete("/api/glossary/{entry_id}")
    async def delete_glossary(entry_id: int) -> dict[str, object]:
        if not repo.delete_glossary_entry(entry_id):
            raise HTTPException(status_code=404, detail="Glossary entry not found.")
        return {"deleted": entry_id}

    # --- Video Projects / Jobs ---

    @app.get("/api/jobs", response_model=list[JobSummary])
    async def list_jobs(q: str | None = Query(default=None, max_length=200)) -> list[JobSummary]:
        return repo.list_jobs(query=q)

    @app.post("/api/jobs", response_model=JobSummary, status_code=201)
    async def create_job(
        file: UploadFile = File(...),
        asr_provider: str = Form("local_whisper"),
        translation_provider: str = Form("local_nllb"),
        translation_model: str = Form(""),
        source_language: str = Form("auto"),
        target_language: str = Form("en"),
        caption_mode: str = Form("translated"),
        preset_id: str = Form("youtube_clean"),
        whisper_model: str = Form(""),
        enable_diarization: bool = Form(False),
    ) -> JobSummary:
        orig_name = Path(file.filename or "video.mp4").name
        ext = Path(orig_name).suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Unsupported file format '{ext or 'unknown'}'. "
                    f"Supported formats: {', '.join(sorted(SUPPORTED_EXTENSIONS))}."
                ),
            )

        try:
            asr_id, tr_id, tr_model, src_lang, tgt_lang, w_model = orchestrator.validate_options(
                asr_provider=asr_provider.strip(),
                translation_provider=translation_provider.strip(),
                translation_model=translation_model.strip(),
                source_language=source_language.strip().lower(),
                target_language=target_language.strip().lower(),
                whisper_model=whisper_model.strip(),
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        job_id = uuid.uuid4().hex
        safe_name = _sanitize_filename(orig_name)
        stored_path = cfg.uploads_dir / f"{job_id}_{safe_name}"

        total_bytes = 0
        try:
            with stored_path.open("wb") as out_fh:
                while True:
                    chunk = await file.read(1024 * 1024)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > cfg.max_upload_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=f"File exceeds maximum allowed size of {cfg.max_upload_mb} MB.",
                        )
                    out_fh.write(chunk)
        except HTTPException:
            stored_path.unlink(missing_ok=True)
            raise
        finally:
            await file.close()

        if total_bytes == 0:
            stored_path.unlink(missing_ok=True)
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")

        try:
            media_info = await asyncio.to_thread(probe_media, stored_path)
        except MediaValidationError as exc:
            stored_path.unlink(missing_ok=True)
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        # Choose initial style preset (auto-selecting vertical/bilingual friendly defaults when requested)
        base_preset = BUILTIN_PRESET_MAP.get(preset_id)
        initial_style = base_preset.style.model_copy() if base_preset else CaptionStyle()
        if caption_mode in {"translated", "original", "bilingual"}:
            initial_style = initial_style.model_copy(update={"caption_mode": caption_mode})

        summary = repo.create_job(
            job_id=job_id,
            filename=orig_name,
            stored_path=stored_path,
            media_kind="video" if media_info.has_video else "audio",
            file_size_bytes=total_bytes,
            duration_sec=media_info.duration_sec,
            video_width=media_info.width,
            video_height=media_info.height,
            video_fps=media_info.fps,
            asr_provider=asr_id,
            translation_provider=tr_id,
            translation_model=tr_model,
            whisper_model=w_model,
            source_language=src_lang,
            target_language=tgt_lang,
            style=initial_style,
            enable_diarization=enable_diarization,
        )
        orchestrator.submit_job(job_id)
        return summary

    @app.get("/api/jobs/{job_id}", response_model=JobDetail)
    async def get_job(
        job_id: str,
        q: str | None = Query(default=None, max_length=200),
    ) -> JobDetail:
        detail = repo.get_job_detail(job_id, segment_query=q)
        if detail is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        return detail

    @app.get("/api/jobs/{job_id}/media")
    async def get_job_media(job_id: str) -> FileResponse:
        row = repo.get_job_row(job_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        media_path = Path(str(row["stored_path"]))
        if not media_path.exists():
            raise HTTPException(status_code=404, detail="Media file is no longer on disk.")
        mime_type, _ = mimetypes.guess_type(str(media_path))
        return FileResponse(
            path=media_path,
            media_type=mime_type or "application/octet-stream",
            filename=str(row["filename"]),
        )

    @app.patch("/api/jobs/{job_id}/style", response_model=CaptionStyle)
    async def update_job_style(job_id: str, payload: CaptionStyle) -> CaptionStyle:
        saved = repo.save_job_style(job_id, payload)
        if saved is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        return saved

    # --- Caption Timeline Editing Endpoints ---

    @app.patch("/api/jobs/{job_id}/segments/{segment_id}", response_model=SegmentModel)
    async def update_segment(
        job_id: str,
        segment_id: int,
        payload: SegmentUpdateRequest,
    ) -> SegmentModel:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        fields_set = payload.model_fields_set
        cleaned_orig = (
            strip_bidi_controls(payload.original_text)
            if payload.original_text is not None
            else None
        )
        cleaned_en = (
            strip_bidi_controls(payload.english_text)
            if payload.english_text is not None
            else None
        )
        cleaned_speaker = (
            strip_bidi_controls(payload.speaker) if payload.speaker is not None else None
        )
        if cleaned_speaker == "":
            cleaned_speaker = None

        updated = repo.update_segment(
            job_id,
            segment_id,
            original_text=cleaned_orig,
            english_text=cleaned_en,
            speaker=cleaned_speaker,
            update_speaker="speaker" in fields_set,
            start_sec=payload.start_sec,
            end_sec=payload.end_sec,
        )
        if updated is None:
            raise HTTPException(status_code=404, detail="Caption segment not found.")
        return updated

    @app.post("/api/jobs/{job_id}/segments", response_model=SegmentModel, status_code=201)
    async def create_segment(job_id: str, payload: SegmentCreateRequest) -> SegmentModel:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        return repo.insert_segment(
            job_id,
            start_sec=payload.start_sec,
            end_sec=payload.end_sec,
            original_text=strip_bidi_controls(payload.original_text),
            english_text=strip_bidi_controls(payload.english_text),
            speaker=strip_bidi_controls(payload.speaker) if payload.speaker else None,
        )

    @app.delete("/api/jobs/{job_id}/segments/{segment_id}")
    async def remove_segment(job_id: str, segment_id: int) -> dict[str, object]:
        if not repo.delete_segment(job_id, segment_id):
            raise HTTPException(status_code=404, detail="Caption segment not found.")
        return {"deleted": segment_id}

    @app.post("/api/jobs/{job_id}/segments/{segment_id}/split", response_model=list[SegmentModel])
    async def split_segment(
        job_id: str,
        segment_id: int,
        payload: SegmentSplitRequest | None = None,
    ) -> list[SegmentModel]:
        try:
            segs = repo.split_segment(
                job_id,
                segment_id,
                split_at_sec=payload.split_at_sec if payload else None,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if segs is None:
            raise HTTPException(status_code=404, detail="Caption segment not found.")
        return segs

    @app.post("/api/jobs/{job_id}/segments/merge", response_model=list[SegmentModel])
    async def merge_segments(job_id: str, payload: SegmentMergeRequest) -> list[SegmentModel]:
        try:
            segs = repo.merge_segments(job_id, payload.first_segment_id, payload.second_segment_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if segs is None:
            raise HTTPException(status_code=404, detail="Caption segments not found.")
        return segs

    @app.post("/api/jobs/{job_id}/find-replace")
    async def find_replace(job_id: str, payload: FindReplaceRequest) -> dict[str, object]:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        count, segs = repo.find_replace_segments(
            job_id,
            find_text=payload.find_text,
            replace_text=payload.replace_text,
            track=payload.track,
            case_sensitive=payload.case_sensitive,
        )
        return {"replaced_segments": count, "segments": [s.model_dump() for s in segs]}

    @app.post("/api/jobs/{job_id}/segments/restore", response_model=list[SegmentModel])
    async def restore_segments(job_id: str, payload: SegmentsRestoreRequest) -> list[SegmentModel]:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        repo.replace_segments(job_id, payload.segments)
        return repo.get_segments(job_id)

    @app.post("/api/jobs/{job_id}/cancel", response_model=JobSummary)
    async def cancel_job(job_id: str) -> JobSummary:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        orchestrator.cancel_job(job_id)
        summary = repo.get_job_summary(job_id)
        assert summary is not None
        return summary

    @app.post("/api/jobs/{job_id}/retry", response_model=JobSummary)
    async def retry_job(job_id: str, payload: RetryRequest | None = None) -> JobSummary:
        row = repo.get_job_row(job_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        if row["status"] in {
            JobStatus.QUEUED.value,
            JobStatus.DOWNLOADING_MODEL.value,
            JobStatus.EXTRACTING.value,
            JobStatus.TRANSCRIBING.value,
            JobStatus.TRANSLATING.value,
        }:
            raise HTTPException(status_code=409, detail="Job is currently running. Cancel it first.")
        media_path = Path(str(row["stored_path"]))
        if not media_path.exists():
            raise HTTPException(status_code=410, detail="Original media file is missing on disk.")

        req = payload or RetryRequest()
        try:
            asr_id, tr_id, tr_model, src_lang, tgt_lang, w_model = orchestrator.validate_options(
                asr_provider=req.asr_provider or str(row["asr_provider"]),
                translation_provider=req.translation_provider or str(row["translation_provider"]),
                translation_model=req.translation_model
                or str(row.get("translation_model") or cfg.default_translation_model),
                source_language=req.source_language or str(row["source_language"]),
                target_language=req.target_language or str(row.get("target_language") or "en"),
                whisper_model=req.whisper_model or str(row["whisper_model"]),
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        diarize = (
            req.enable_diarization
            if req.enable_diarization is not None
            else bool(row["enable_diarization"])
        )
        repo.replace_segments(job_id, [])
        repo.update_job(
            job_id,
            status=JobStatus.QUEUED,
            stage_message="Queued for re-generation",
            progress=0,
            asr_provider=asr_id,
            translation_provider=tr_id,
            translation_model=tr_model,
            source_language=src_lang,
            target_language=tgt_lang,
            whisper_model=w_model,
            enable_diarization=diarize,
            detected_language=None,
            detected_language_probability=None,
            error_message=None,
        )
        orchestrator.submit_job(job_id)
        summary = repo.get_job_summary(job_id)
        assert summary is not None
        return summary

    # --- Primary Video Export Queue (Burned-In + Soft Subtitled MP4) ---

    @app.get("/api/jobs/{job_id}/export-estimate")
    async def get_export_estimate(
        job_id: str,
        resolution: str = Query("original"),
    ) -> dict[str, object]:
        summary = repo.get_job_summary(job_id)
        if summary is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        est_mb = estimate_export_size_mb(
            summary.duration_sec or 10.0,
            resolution,
            summary.video_height or 720,
        )
        return {"estimated_mb": est_mb, "resolution": resolution}

    @app.post("/api/jobs/{job_id}/exports", response_model=ExportRecord, status_code=201)
    async def create_video_export(job_id: str, payload: ExportCreateRequest) -> ExportRecord:
        detail = repo.get_job_detail(job_id)
        if detail is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        style = payload.style or detail.style
        if payload.style is not None:
            repo.save_job_style(job_id, payload.style)
        try:
            record = video_exporter.submit_export(
                job_id=job_id,
                style=style,
                resolution=payload.resolution,
                encoder=payload.encoder,
                quality_mode=payload.quality_mode,
                codec=payload.codec,
                burn_in=payload.burn_in,
                soft_subtitles=payload.soft_subtitles,
                include_speakers=payload.include_speakers,
                output_dir=payload.output_dir,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return ExportRecord(**record)

    @app.get("/api/exports", response_model=list[ExportRecord])
    async def list_all_exports(job_id: str | None = Query(default=None)) -> list[ExportRecord]:
        return repo.list_exports(job_id=job_id)

    @app.get("/api/exports/{export_id}", response_model=ExportRecord)
    async def get_export(export_id: str) -> ExportRecord:
        rec = repo.get_export(export_id)
        if rec is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        return rec

    @app.post("/api/exports/{export_id}/cancel", response_model=ExportRecord)
    async def cancel_export(export_id: str) -> ExportRecord:
        if repo.get_export(export_id) is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        video_exporter.cancel_export(export_id)
        rec = repo.get_export(export_id)
        assert rec is not None
        return rec

    @app.post("/api/exports/{export_id}/retry", response_model=ExportRecord, status_code=201)
    async def retry_export(export_id: str) -> ExportRecord:
        raw = repo.get_export_row(export_id)
        if raw is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        style = CaptionStyle()
        if raw.get("style_json"):
            try:
                style = CaptionStyle.model_validate_json(str(raw["style_json"]))
            except Exception:
                style = CaptionStyle()
        try:
            record = video_exporter.submit_export(
                job_id=str(raw["job_id"]),
                style=style,
                resolution=str(raw["resolution"] or "original"),
                encoder=str(raw["encoder_requested"] or "auto"),
                burn_in=bool(raw["burn_in"]),
                soft_subtitles=bool(raw["soft_subtitles"]),
                output_dir=str(Path(str(raw["output_path"])).parent),
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return ExportRecord(**record)

    @app.get("/api/exports/{export_id}/download")
    async def download_exported_video(export_id: str) -> FileResponse:
        rec = repo.get_export(export_id)
        if rec is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        p = Path(rec.output_path)
        if not p.exists():
            raise HTTPException(status_code=404, detail="Exported MP4 file is no longer on disk.")
        return FileResponse(path=p, media_type="video/mp4", filename=p.name)

    @app.post("/api/exports/{export_id}/open-file")
    async def open_exported_video(export_id: str) -> dict[str, str]:
        rec = repo.get_export(export_id)
        if rec is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        try:
            open_in_os_player(Path(rec.output_path))
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"opened": rec.output_path}

    @app.post("/api/exports/{export_id}/open-folder")
    async def open_exported_folder(export_id: str) -> dict[str, str]:
        rec = repo.get_export(export_id)
        if rec is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        open_in_file_explorer(Path(rec.output_path))
        return {"folder": str(Path(rec.output_path).parent)}

    @app.delete("/api/exports/{export_id}")
    async def delete_export(export_id: str) -> dict[str, str]:
        video_exporter.cancel_export(export_id)
        out_path_str = repo.delete_export(export_id)
        if out_path_str is None:
            raise HTTPException(status_code=404, detail="Export not found.")
        Path(out_path_str).unlink(missing_ok=True)
        return {"deleted": export_id}

    # --- Optional Sidecar Subtitle Download (ASS / SRT / VTT / TXT) ---

    @app.get("/api/jobs/{job_id}/export")
    async def export_job_subtitle_file(
        job_id: str,
        format: ExportFormat = Query("srt"),
        track: ExportTrack = Query("english"),
        include_speakers: bool = Query(True),
    ) -> Response:
        detail = repo.get_job_detail(job_id)
        if detail is None:
            raise HTTPException(status_code=404, detail="Project not found.")

        stem = _sanitize_filename(Path(detail.filename).stem)
        if format == "ass":
            mode_map = {"english": "translated", "original": "original", "bilingual": "bilingual"}
            style = detail.style.model_copy(update={"caption_mode": mode_map.get(track, "translated")})
            ass_content = generate_ass_document(
                [seg.model_dump() for seg in detail.segments],
                style,
                play_res_x=detail.video_width or 1280,
                play_res_y=detail.video_height or 720,
                source_language=detail.detected_language or detail.source_language,
                target_language=detail.target_language,
                include_speakers=include_speakers,
            )
            download_name = f"{stem}_{track}.ass"
            return Response(
                content=ass_content.encode("utf-8-sig"),
                media_type="text/plain; charset=utf-8",
                headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
            )

        content, media_type, ext = export_segments(
            [seg.model_dump() for seg in detail.segments],
            fmt=format,
            track=track,
            include_speakers=include_speakers,
        )
        download_name = f"{stem}_{track}.{ext}"
        return Response(
            content=content.encode("utf-8"),
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
        )

    @app.delete("/api/jobs/{job_id}")
    async def delete_job(job_id: str) -> dict[str, str]:
        if repo.get_job_row(job_id) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
        orchestrator.cancel_job(job_id)
        # Also delete any rendered export files linked to this project
        for exp in repo.list_exports(job_id=job_id):
            video_exporter.cancel_export(exp.id)
            Path(exp.output_path).unlink(missing_ok=True)
        stored_path_str = repo.delete_job(job_id)
        if stored_path_str:
            Path(stored_path_str).unlink(missing_ok=True)
        return {"deleted": job_id}

    if (cfg.frontend_dist_dir / "index.html").exists():
        assets_dir = cfg.frontend_dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        icons_dir = cfg.frontend_dist_dir / "icons"
        if icons_dir.exists():
            app.mount("/icons", StaticFiles(directory=str(icons_dir)), name="icons")
        brand_dir = cfg.frontend_dist_dir / "brand"
        if brand_dir.exists():
            app.mount("/brand", StaticFiles(directory=str(brand_dir)), name="brand")
        media_dir = cfg.frontend_dist_dir / "media"
        if media_dir.exists():
            app.mount("/media", StaticFiles(directory=str(media_dir)), name="media")

        @app.get("/favicon.ico", include_in_schema=False)
        async def serve_favicon() -> FileResponse:
            fav = cfg.frontend_dist_dir / "favicon.ico"
            if fav.exists():
                return FileResponse(fav, media_type="image/x-icon")
            return FileResponse(cfg.frontend_dist_dir / "icons" / "icon.ico", media_type="image/x-icon")

        @app.get("/manifest.webmanifest", include_in_schema=False)
        async def serve_manifest() -> FileResponse:
            return FileResponse(
                cfg.frontend_dist_dir / "manifest.webmanifest",
                media_type="application/manifest+json",
            )

        @app.get("/sw.js", include_in_schema=False)
        async def serve_sw() -> FileResponse:
            return FileResponse(
                cfg.frontend_dist_dir / "sw.js",
                media_type="application/javascript",
            )

        @app.get("/studio", include_in_schema=False)
        @app.get("/studio/", include_in_schema=False)
        async def serve_studio_entry() -> FileResponse:
            studio_html = cfg.frontend_dist_dir / "studio" / "index.html"
            if studio_html.exists():
                return FileResponse(studio_html)
            return FileResponse(cfg.frontend_dist_dir / "index.html")

        @app.get("/", include_in_schema=False)
        async def serve_spa_root() -> FileResponse:
            return FileResponse(cfg.frontend_dist_dir / "index.html")

    return app


app = create_app()
