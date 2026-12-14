from __future__ import annotations

import asyncio
import shutil
import threading
import uuid
from collections import Counter
from pathlib import Path

from app.audio import MediaValidationError, extract_pcm_wav, probe_media, split_wav_chunks
from app.config import (
    SUPPORTED_LANGUAGE_CODES,
    TARGET_LANGUAGE_CODES,
    VALID_TRANSLATION_MODEL_IDS,
    VALID_WHISPER_MODEL_IDS,
    Settings,
)
from app.formatter import RawSegment, align_english_segments, stitch_chunk_segments
from app.model_manager import ASR_BY_SHORT_ID, LocalModelManager
from app.models import JobStatus, ProviderStatus
from app.providers.assemblyai import AssemblyAIProvider
from app.providers.base import ASRProvider, JobCancelledError, ProviderError, TranslationProvider
from app.providers.deepgram import DeepgramASRProvider
from app.providers.gemini_provider import GeminiASRProvider, GeminiTranslationProvider
from app.providers.local_nllb import LocalNLLBTranslationProvider
from app.providers.local_whisper import LocalWhisperProvider, evict_whisper_cache
from app.providers.openai_provider import OpenAIASRProvider, OpenAITranslationProvider
from app.script_validator import (
    assess_asr_segment,
    base_language_code,
    check_english_translation_quality,
)
from app.storage import JobRepository
from app.subtitle_sync import resegment_with_word_timings

_OFFLINE_SETTING_KEY = "strict_offline_mode"


class JobOrchestrator:
    def __init__(self, settings: Settings, repo: JobRepository) -> None:
        self.settings = settings
        self.repo = repo
        self.model_manager = LocalModelManager(settings.models_dir)
        self.local_whisper = LocalWhisperProvider(settings, self.model_manager)
        self.local_nllb = LocalNLLBTranslationProvider(
            self.model_manager,
            device=settings.whisper_device,
            compute_type=settings.whisper_compute_type,
        )
        self.asr_providers: dict[str, ASRProvider] = {
            "local_whisper": self.local_whisper,
            "deepgram": DeepgramASRProvider(settings),
            "assemblyai": AssemblyAIProvider(settings),
            "openai": OpenAIASRProvider(settings),
            "gemini": GeminiASRProvider(settings),
        }
        self.translation_providers: dict[str, TranslationProvider] = {
            "local_nllb": self.local_nllb,
            "openai": OpenAITranslationProvider(settings),
            "gemini": GeminiTranslationProvider(settings),
        }
        self._cancel_events: dict[str, threading.Event] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._active_run_ids: dict[str, str] = {}

    def is_offline_mode(self) -> bool:
        stored = self.repo.get_setting(_OFFLINE_SETTING_KEY)
        if stored is None:
            return self.settings.strict_offline_default
        return stored == "1"

    def set_offline_mode(self, enabled: bool) -> bool:
        self.repo.set_setting(_OFFLINE_SETTING_KEY, "1" if enabled else "0")
        return enabled

    def get_asr_provider_statuses(self) -> list[ProviderStatus]:
        statuses = [
            ProviderStatus(
                id="local_whisper",
                name="Local Whisper (100% Offline CTranslate2 CPU)",
                kind="asr",
                offline=True,
                configured=True,
                supports_diarization=False,
                note="Runs entirely on your machine with word-level timestamps. Zero video leaves your PC.",
            ),
        ]
        if self.settings.enable_cloud_extensions:
            statuses.extend(
                [
                    ProviderStatus(
                        id="deepgram",
                        name="Deepgram Nova-3 (Optional Cloud Extension)",
                        kind="asr",
                        offline=False,
                        configured=bool(self.settings.deepgram_api_key),
                        supports_diarization=True,
                        note="Optional cloud extension: native Arabic dialect model + word timestamps.",
                    ),
                    ProviderStatus(
                        id="assemblyai",
                        name="AssemblyAI Universal (Optional Cloud Extension)",
                        kind="asr",
                        offline=False,
                        configured=bool(self.settings.assemblyai_api_key),
                        supports_diarization=True,
                        note="Optional cloud extension: multilingual ASR + speaker diarization.",
                    ),
                    ProviderStatus(
                        id="openai",
                        name=f"OpenAI Audio ({self.settings.openai_asr_model})",
                        kind="asr",
                        offline=False,
                        configured=bool(self.settings.openai_api_key),
                        supports_diarization=False,
                        note="Optional external cloud extension.",
                    ),
                    ProviderStatus(
                        id="gemini",
                        name=f"Google Gemini ({self.settings.gemini_model})",
                        kind="asr",
                        offline=False,
                        configured=bool(self.settings.gemini_api_key),
                        supports_diarization=True,
                        note="Optional external cloud extension.",
                    ),
                ]
            )
        return statuses

    def get_translation_provider_statuses(self) -> list[ProviderStatus]:
        statuses = [
            ProviderStatus(
                id="local_nllb",
                name="Local Neural Translation — NLLB-200 + Glossary (Recommended, Offline)",
                kind="translation",
                offline=True,
                configured=True,
                supports_diarization=False,
                note="Two-stage local translation supporting Arabic MSA & dialects (Egyptian/Gulf/Levantine/Moroccan), Urdu, Persian, Bengali + custom glossary.",
            ),
            ProviderStatus(
                id="whisper_direct",
                name="Local Whisper Direct Translate (Audio -> English)",
                kind="translation",
                offline=True,
                configured=True,
                supports_diarization=False,
                note="Offline speech-to-English via Whisper task=translate (small/medium only; English target only).",
            ),
            ProviderStatus(
                id="none",
                name="None (Original Subtitles Only)",
                kind="translation",
                offline=True,
                configured=True,
                supports_diarization=False,
                note="Skip translation and keep verbatim source-language captions only.",
            ),
        ]
        if self.settings.enable_cloud_extensions:
            statuses.extend(
                [
                    ProviderStatus(
                        id="openai",
                        name=f"OpenAI ({self.settings.openai_translate_model})",
                        kind="translation",
                        offline=False,
                        configured=bool(self.settings.openai_api_key),
                        supports_diarization=False,
                        note="Optional external cloud extension.",
                    ),
                    ProviderStatus(
                        id="gemini",
                        name=f"Google Gemini ({self.settings.gemini_model})",
                        kind="translation",
                        offline=False,
                        configured=bool(self.settings.gemini_api_key),
                        supports_diarization=False,
                        note="Optional external cloud extension.",
                    ),
                ]
            )
        return statuses

    def validate_options(
        self,
        *,
        asr_provider: str,
        translation_provider: str,
        translation_model: str,
        source_language: str,
        target_language: str,
        whisper_model: str,
    ) -> tuple[str, str, str, str, str, str]:
        if asr_provider not in self.asr_providers:
            raise ValueError(f"Unsupported ASR provider: {asr_provider}")
        if translation_provider not in {"local_nllb", "whisper_direct", "openai", "gemini", "none"}:
            raise ValueError(f"Unsupported translation provider: {translation_provider}")
        if source_language not in SUPPORTED_LANGUAGE_CODES:
            raise ValueError(f"Unsupported source language code: {source_language}")
        tgt_lang = (target_language or "en").strip().lower()
        if tgt_lang not in TARGET_LANGUAGE_CODES:
            raise ValueError(f"Unsupported target subtitle language: {tgt_lang}")

        chosen_model = whisper_model or self.settings.default_whisper_model
        if chosen_model not in VALID_WHISPER_MODEL_IDS:
            raise ValueError(f"Unsupported Whisper model: {chosen_model}")

        chosen_tr_model = translation_model or self.settings.default_translation_model
        if chosen_tr_model not in VALID_TRANSLATION_MODEL_IDS:
            raise ValueError(f"Unsupported translation model: {chosen_tr_model}")

        offline_now = self.is_offline_mode()
        if asr_provider != "local_whisper":
            if offline_now or not self.settings.enable_cloud_extensions:
                raise ValueError(
                    "External cloud ASR extensions are disabled in Local / Offline mode. Use Local Whisper."
                )
            if asr_provider == "deepgram" and not self.settings.deepgram_api_key:
                raise ValueError("DEEPGRAM_API_KEY is not configured in .env.")
            if asr_provider == "assemblyai" and not self.settings.assemblyai_api_key:
                raise ValueError("ASSEMBLYAI_API_KEY is not configured in .env.")
            if asr_provider == "openai" and not self.settings.openai_api_key:
                raise ValueError("OPENAI_API_KEY is not configured in .env.")
            if asr_provider == "gemini" and not self.settings.gemini_api_key:
                raise ValueError("GEMINI_API_KEY is not configured in .env.")

        if translation_provider in {"openai", "gemini"}:
            if offline_now or not self.settings.enable_cloud_extensions:
                raise ValueError(
                    "External cloud translation extensions are disabled in Local / Offline mode. Use Local NLLB-200."
                )
            if translation_provider == "openai" and not self.settings.openai_api_key:
                raise ValueError("OPENAI_API_KEY is not configured in .env.")
            if translation_provider == "gemini" and not self.settings.gemini_api_key:
                raise ValueError("GEMINI_API_KEY is not configured in .env.")

        asr_spec = ASR_BY_SHORT_ID.get(chosen_model)
        if (
            translation_provider == "whisper_direct"
            and asr_spec is not None
            and not asr_spec.supports_whisper_translate
        ):
            raise ValueError(
                f"'{asr_spec.name}' does not reliably support built-in Whisper translation. "
                "Use 'Local Neural Translation (NLLB-200)' for accurate subtitles."
            )
        if translation_provider == "whisper_direct" and tgt_lang != "en":
            raise ValueError(
                "Whisper Direct Translate only outputs English. Choose Local NLLB-200 for non-English target subtitles."
            )

        if offline_now:
            if asr_provider == "local_whisper" and self.model_manager.get_ready_path(chosen_model) is None:
                raise ValueError(
                    f"ASR model '{chosen_model}' is not downloaded locally and Strict Offline Mode is enabled. "
                    "Disable Strict Offline Mode briefly to download it in AI Models, or pick a cached model."
                )
            if (
                translation_provider == "local_nllb"
                and base_language_code(source_language) != tgt_lang
                and self.model_manager.get_ready_path(chosen_tr_model) is None
            ):
                raise ValueError(
                    f"Translation model '{chosen_tr_model}' is not downloaded locally and Strict Offline Mode is enabled. "
                    "Download it in AI Models first or switch to Original Subtitles Only."
                )

        return asr_provider, translation_provider, chosen_tr_model, source_language, tgt_lang, chosen_model

    def submit_job(self, job_id: str) -> None:
        prev_ev = self._cancel_events.get(job_id)
        if prev_ev is not None:
            prev_ev.set()

        run_id = uuid.uuid4().hex
        cancel_event = threading.Event()
        self._active_run_ids[job_id] = run_id
        self._cancel_events[job_id] = cancel_event
        task = asyncio.create_task(self._run_job(job_id, run_id, cancel_event))
        self._tasks[job_id] = task

        def _cleanup_refs(_done: asyncio.Task[None]) -> None:
            if self._active_run_ids.get(job_id) == run_id:
                self._tasks.pop(job_id, None)
                self._cancel_events.pop(job_id, None)
                self._active_run_ids.pop(job_id, None)

        task.add_done_callback(_cleanup_refs)

    def cancel_job(self, job_id: str) -> bool:
        ev = self._cancel_events.get(job_id)
        if ev is not None:
            ev.set()
            self.repo.update_job(
                job_id,
                status=JobStatus.CANCELLED,
                stage_message="Cancellation requested...",
            )
            return True
        row = self.repo.get_job_row(job_id)
        if row and row["status"] in {
            JobStatus.QUEUED.value,
            JobStatus.DOWNLOADING_MODEL.value,
            JobStatus.EXTRACTING.value,
            JobStatus.TRANSCRIBING.value,
            JobStatus.TRANSLATING.value,
        }:
            self.repo.update_job(
                job_id,
                status=JobStatus.CANCELLED,
                stage_message="Cancelled by user",
            )
            return True
        return False

    def delete_cached_model(self, model_key: str) -> bool:
        ready = self.model_manager.get_ready_path(model_key)
        if ready is not None:
            evict_whisper_cache(ready)
        return self.model_manager.delete_model(model_key)

    async def shutdown(self) -> None:
        for ev in self._cancel_events.values():
            ev.set()
        pending = list(self._tasks.values())
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

    def _work_dir_for(self, job_id: str, run_id: str) -> Path:
        return self.settings.work_dir / f"{job_id}_{run_id}"

    async def _run_job(self, job_id: str, run_id: str, cancel_event: threading.Event) -> None:
        work_dir = self._work_dir_for(job_id, run_id)
        cancel_check = cancel_event.is_set

        def _is_current() -> bool:
            return self._active_run_ids.get(job_id) == run_id

        def _update_if_current(**fields: object) -> None:
            if _is_current():
                self.repo.update_job(job_id, **fields)

        try:
            row = self.repo.get_job_row(job_id)
            if row is None:
                return

            stored_path = Path(str(row["stored_path"]))
            asr_provider_id = str(row["asr_provider"])
            translation_provider_id = str(row["translation_provider"])
            translation_model_id = str(row.get("translation_model") or self.settings.default_translation_model)
            whisper_model = str(row["whisper_model"])
            source_language = str(row["source_language"])
            target_language = str(row.get("target_language") or "en")
            enable_diarization = bool(row["enable_diarization"])
            offline_mode = self.is_offline_mode()

            if cancel_check():
                raise JobCancelledError("Cancelled before starting.")

            # Stage 0: Ensure local ASR model is cached
            if asr_provider_id == "local_whisper" and self.model_manager.get_ready_path(whisper_model) is None:
                def _asr_dl_cb(pct: int, msg: str) -> None:
                    _update_if_current(
                        status=JobStatus.DOWNLOADING_MODEL,
                        stage_message=msg,
                        progress=min(15, max(1, int(pct * 0.15))),
                    )

                _update_if_current(
                    status=JobStatus.DOWNLOADING_MODEL,
                    stage_message=f"Downloading local ASR model ({whisper_model})...",
                    progress=2,
                )
                await asyncio.to_thread(
                    self.model_manager.ensure_model_ready_sync,
                    whisper_model,
                    offline_mode=offline_mode,
                    cancel_check=cancel_check,
                    progress_callback=_asr_dl_cb,
                )

            # Stage 1: Validate video/audio & extract lossless 16 kHz mono WAV while keeping video untouched
            _update_if_current(
                status=JobStatus.EXTRACTING,
                stage_message="Extracting 16 kHz audio track from video locally...",
                progress=16,
                error_message=None,
            )
            media_info = await asyncio.to_thread(probe_media, stored_path)
            wav_path = work_dir / "extracted_16k_mono.wav"
            extracted_duration = await asyncio.to_thread(
                extract_pcm_wav,
                stored_path,
                wav_path,
                cancel_check,
            )
            effective_duration = extracted_duration or media_info.duration_sec

            chunks = await asyncio.to_thread(
                split_wav_chunks,
                wav_path,
                effective_duration,
                work_dir / "chunks",
                self.settings.chunk_duration_seconds,
                self.settings.chunk_overlap_seconds,
                cancel_check,
            )
            _update_if_current(
                media_kind="video" if media_info.has_video else "audio",
                duration_sec=effective_duration,
                video_width=media_info.width,
                video_height=media_info.height,
                video_fps=media_info.fps,
                chunk_count=len(chunks),
                progress=22,
            )

            # Stage 2: Transcribe each chunk with word-level timestamps
            asr_provider = self.asr_providers[asr_provider_id]
            chunk_segments: list[tuple[float, list[RawSegment]]] = []
            lang_votes: Counter[str] = Counter()
            lang_probs: dict[str, list[float]] = {}

            for idx, chunk in enumerate(chunks):
                if cancel_check():
                    raise JobCancelledError("Cancelled during transcription.")
                chunk_label = (
                    f"Recognizing speech & word timings ({idx + 1}/{len(chunks)})..."
                    if len(chunks) > 1
                    else f"Recognizing speech & word timings (Whisper {whisper_model})..."
                )
                pct = 22 + int((idx / max(1, len(chunks))) * 38)
                _update_if_current(
                    status=JobStatus.TRANSCRIBING,
                    stage_message=chunk_label,
                    progress=pct,
                )
                if isinstance(asr_provider, LocalWhisperProvider):
                    result = await asr_provider.transcribe(
                        chunk.path,
                        source_language=source_language,
                        enable_diarization=enable_diarization,
                        whisper_model=whisper_model,
                        cancel_check=cancel_check,
                        offline_mode=offline_mode,
                    )
                else:
                    result = await asr_provider.transcribe(
                        chunk.path,
                        source_language=source_language,
                        enable_diarization=enable_diarization,
                        whisper_model=whisper_model,
                        cancel_check=cancel_check,
                    )
                chunk_segments.append((chunk.start_offset_sec, result.segments))
                if result.detected_language:
                    code = result.detected_language.strip().lower()
                    lang_votes[code] += max(1, len(result.segments))
                    if result.language_probability is not None:
                        lang_probs.setdefault(code, []).append(result.language_probability)

            stitched_raw = stitch_chunk_segments(
                chunk_segments,
                overlap_seconds=float(self.settings.chunk_overlap_seconds),
            )
            # Break overlong sentences into readable subtitle blocks using word timestamps
            stitched_original = resegment_with_word_timings(stitched_raw)

            detected_lang: str | None = None
            detected_prob: float | None = None
            if source_language != "auto":
                detected_lang = source_language
                probs = lang_probs.get(base_language_code(source_language) or "")
                if probs:
                    detected_prob = round(sum(probs) / len(probs), 4)
            elif lang_votes:
                detected_lang = lang_votes.most_common(1)[0][0]
                probs = lang_probs.get(detected_lang)
                if probs:
                    detected_prob = round(sum(probs) / len(probs), 4)

            for seg in stitched_original:
                assessment = assess_asr_segment(
                    text=seg.text,
                    lang_code=detected_lang,
                    confidence=seg.confidence,
                    no_speech_prob=seg.no_speech_prob,
                    compression_ratio=seg.compression_ratio,
                )
                seg.uncertain = assessment.uncertain
                seg.severe_corrupt = assessment.severe_corrupt
                seg.uncertainty_reason = assessment.reason_text

            _update_if_current(
                detected_language=detected_lang,
                detected_language_probability=detected_prob,
                progress=62,
            )

            if cancel_check():
                raise JobCancelledError("Cancelled before translation.")

            # Stage 3: Translate captions with glossary enforcement
            translated_lines: list[str]
            same_language = base_language_code(detected_lang) == base_language_code(target_language)

            if not stitched_original:
                translated_lines = []
            elif translation_provider_id == "none":
                translated_lines = [seg.text if same_language else "" for seg in stitched_original]
            elif same_language:
                translated_lines = [seg.text for seg in stitched_original]
            elif translation_provider_id == "local_nllb":
                if self.model_manager.get_ready_path(translation_model_id) is None:
                    def _tr_dl_cb(pct: int, msg: str) -> None:
                        _update_if_current(
                            status=JobStatus.DOWNLOADING_MODEL,
                            stage_message=msg,
                            progress=62 + int(pct * 0.14),
                        )

                    _update_if_current(
                        status=JobStatus.DOWNLOADING_MODEL,
                        stage_message=f"Downloading local translation model ({translation_model_id})...",
                        progress=63,
                    )
                    await asyncio.to_thread(
                        self.model_manager.ensure_model_ready_sync,
                        translation_model_id,
                        offline_mode=offline_mode,
                        cancel_check=cancel_check,
                        progress_callback=_tr_dl_cb,
                    )

                def _tr_progress_cb(pct: int, msg: str) -> None:
                    _update_if_current(
                        status=JobStatus.TRANSLATING,
                        stage_message=msg,
                        progress=76 + int(pct * 0.20),
                    )

                _update_if_current(
                    status=JobStatus.TRANSLATING,
                    stage_message=f"Translating {len(stitched_original)} captions locally ({target_language.upper()})...",
                    progress=76,
                )
                glossary_dicts = [g.model_dump() for g in self.repo.list_glossary()]
                translated_lines = await self.local_nllb.translate_segments(
                    stitched_original,
                    source_language=detected_lang or source_language,
                    target_language=target_language,
                    cancel_check=cancel_check,
                    translation_model_id=translation_model_id,
                    offline_mode=offline_mode,
                    glossary_entries=glossary_dicts,
                    progress_callback=_tr_progress_cb,
                )
            elif translation_provider_id == "whisper_direct":
                translated_chunks: list[tuple[float, list[RawSegment]]] = []
                for idx, chunk in enumerate(chunks):
                    if cancel_check():
                        raise JobCancelledError("Cancelled during offline Whisper translation.")
                    pct = 66 + int((idx / max(1, len(chunks))) * 28)
                    _update_if_current(
                        status=JobStatus.TRANSLATING,
                        stage_message=f"Translating audio locally with Whisper ({idx + 1}/{len(chunks)})...",
                        progress=pct,
                    )
                    tr_res = await self.local_whisper.translate_audio_direct(
                        chunk.path,
                        source_language=detected_lang or source_language,
                        whisper_model=whisper_model,
                        cancel_check=cancel_check,
                        offline_mode=offline_mode,
                    )
                    translated_chunks.append((chunk.start_offset_sec, tr_res.segments))

                stitched_english = stitch_chunk_segments(
                    translated_chunks,
                    overlap_seconds=float(self.settings.chunk_overlap_seconds),
                )
                translated_lines = align_english_segments(stitched_original, stitched_english)
            else:
                _update_if_current(
                    status=JobStatus.TRANSLATING,
                    stage_message=f"Translating {len(stitched_original)} captions ({translation_provider_id})...",
                    progress=75,
                )
                translator = self.translation_providers[translation_provider_id]
                translated_lines = await translator.translate_segments(
                    stitched_original,
                    source_language=detected_lang or source_language,
                    target_language=target_language,
                    cancel_check=cancel_check,
                )

            if cancel_check() or not _is_current():
                raise JobCancelledError("Cancelled before saving results.")

            db_segments: list[dict[str, object]] = []
            for idx, seg in enumerate(stitched_original):
                tr_text = translated_lines[idx] if idx < len(translated_lines) else ""
                uncertain = seg.uncertain
                reasons: list[str] = [seg.uncertainty_reason] if seg.uncertainty_reason else []

                if (
                    translation_provider_id != "none"
                    and target_language == "en"
                    and not same_language
                    and not seg.severe_corrupt
                ):
                    tr_bad, tr_reason = check_english_translation_quality(
                        seg.text,
                        tr_text,
                        detected_lang,
                    )
                    if tr_bad and tr_reason:
                        uncertain = True
                        reasons.append(tr_reason)

                db_segments.append(
                    {
                        "start_sec": seg.start_sec,
                        "end_sec": seg.end_sec,
                        "speaker": seg.speaker,
                        "original_text": seg.text,
                        "english_text": tr_text,
                        "confidence": seg.confidence,
                        "uncertain": uncertain,
                        "uncertainty_reason": "; ".join(reasons) if reasons else None,
                        "edited": False,
                        "words": seg.words or [],
                    }
                )

            self.repo.replace_segments(job_id, db_segments)
            uncertain_total = sum(1 for s in db_segments if s["uncertain"])
            if not db_segments:
                done_msg = "Captions ready (no clear speech detected)"
            elif uncertain_total > 0:
                done_msg = f"Ready to edit & export ({len(db_segments)} captions, {uncertain_total} flagged)"
            else:
                done_msg = f"Ready to edit & export ({len(db_segments)} synchronized captions)"

            _update_if_current(
                status=JobStatus.COMPLETED,
                stage_message=done_msg,
                progress=100,
                error_message=None,
            )

        except JobCancelledError:
            _update_if_current(
                status=JobStatus.CANCELLED,
                stage_message="Cancelled by user",
                error_message=None,
            )
        except (MediaValidationError, ProviderError, ValueError, RuntimeError) as exc:
            _update_if_current(
                status=JobStatus.FAILED,
                stage_message="Failed",
                error_message=str(exc),
            )
        except Exception as exc:  # noqa: BLE001
            _update_if_current(
                status=JobStatus.FAILED,
                stage_message="Unexpected error",
                error_message=f"{type(exc).__name__}: {exc}",
            )
        finally:
            if work_dir.exists():
                shutil.rmtree(work_dir, ignore_errors=True)
