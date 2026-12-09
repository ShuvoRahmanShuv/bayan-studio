from __future__ import annotations

import asyncio
import math
import os
import threading
import wave
from pathlib import Path
from typing import Any

import numpy as np

from app.config import Settings, VALID_WHISPER_MODEL_IDS
from app.formatter import RawSegment, strip_bidi_controls
from app.model_manager import LocalModelManager
from app.providers.base import ASRProvider, ASRResult, CancelCheck, JobCancelledError, ProviderError
from app.script_validator import base_language_code

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

_MODEL_LOCK = threading.Lock()
_MODEL_CACHE: dict[tuple[str, str, str], Any] = {}


def _load_pcm16_mono_wav(wav_path: Path) -> np.ndarray:
    """Read our FFmpeg-extracted 16 kHz mono 16-bit PCM WAV into float32 [-1, 1] directly."""
    with wave.open(str(wav_path), "rb") as wf:
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2 or wf.getframerate() != 16000:
            raise ProviderError(
                f"Expected 16 kHz mono 16-bit PCM WAV, got "
                f"{wf.getframerate()} Hz, {wf.getnchannels()} ch, {wf.getsampwidth() * 8}-bit."
            )
        pcm_bytes = wf.readframes(wf.getnframes())
    if not pcm_bytes:
        return np.zeros(0, dtype=np.float32)
    return np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0


def _get_whisper_model(model_dir: Path, device: str, compute_type: str) -> Any:
    key = (str(model_dir), device, compute_type)
    with _MODEL_LOCK:
        cached = _MODEL_CACHE.get(key)
        if cached is not None:
            return cached
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            raise ProviderError(
                "faster-whisper is not installed in this backend environment."
            ) from exc

        cpu_threads = max(2, min(6, (os.cpu_count() or 4)))
        model = WhisperModel(
            str(model_dir),
            device=device,
            compute_type=compute_type,
            cpu_threads=cpu_threads,
            local_files_only=True,
        )
        _MODEL_CACHE[key] = model
        return model


def evict_whisper_cache(model_dir: Path | None = None) -> None:
    with _MODEL_LOCK:
        if model_dir is None:
            _MODEL_CACHE.clear()
            return
        target = str(model_dir)
        for key in list(_MODEL_CACHE.keys()):
            if key[0] == target:
                _MODEL_CACHE.pop(key, None)


class LocalWhisperProvider(ASRProvider):
    """Offline CTranslate2 Whisper provider loaded strictly from LocalModelManager."""

    provider_id = "local_whisper"

    def __init__(self, settings: Settings, model_manager: LocalModelManager) -> None:
        self.settings = settings
        self.model_manager = model_manager

    def _run_whisper_sync(
        self,
        wav_path: Path,
        *,
        task: str,
        source_language: str,
        whisper_model: str,
        offline_mode: bool,
        cancel_check: CancelCheck,
        progress_callback: Any | None = None,
    ) -> ASRResult:
        if cancel_check():
            raise JobCancelledError("Job cancelled before local Whisper inference.")

        chosen_model = (
            whisper_model
            if whisper_model in VALID_WHISPER_MODEL_IDS
            else self.settings.default_whisper_model
        )
        model_dir = self.model_manager.ensure_model_ready_sync(
            chosen_model,
            offline_mode=offline_mode,
            cancel_check=cancel_check,
            progress_callback=progress_callback,
        )
        model = _get_whisper_model(
            model_dir,
            self.settings.whisper_device,
            self.settings.whisper_compute_type,
        )

        # Strip regional dialect suffix (e.g. ar-eg, ar-gulf, ar-lev -> ar) for Whisper ISO tag.
        lang_arg = base_language_code(source_language)
        audio_array = _load_pcm16_mono_wav(wav_path)
        if audio_array.size == 0:
            return ASRResult(segments=[], detected_language=lang_arg)

        def _execute(use_vad: bool) -> ASRResult:
            seg_iter, info = model.transcribe(
                audio_array,
                task=task,
                language=lang_arg,
                beam_size=5,
                vad_filter=use_vad,
                word_timestamps=(task == "transcribe"),
                condition_on_previous_text=True,
            )
            results: list[RawSegment] = []
            for seg in seg_iter:
                if cancel_check():
                    raise JobCancelledError("Job cancelled during local Whisper inference.")
                cleaned = strip_bidi_controls(seg.text)
                if not cleaned:
                    continue
                avg_lp = getattr(seg, "avg_logprob", None)
                conf = (
                    round(math.exp(max(-5.0, min(0.0, float(avg_lp)))), 3)
                    if avg_lp is not None
                    else None
                )
                no_speech = getattr(seg, "no_speech_prob", None)
                comp_ratio = getattr(seg, "compression_ratio", None)
                raw_words = getattr(seg, "words", None) or []
                word_list: list[dict[str, object]] = []
                for w in raw_words:
                    w_txt = strip_bidi_controls(str(getattr(w, "word", "") or ""))
                    if not w_txt:
                        continue
                    ws = max(0.0, round(float(getattr(w, "start", seg.start)), 3))
                    we = max(ws, round(float(getattr(w, "end", seg.end)), 3))
                    wp = getattr(w, "probability", None)
                    word_list.append(
                        {
                            "word": w_txt,
                            "start": ws,
                            "end": we,
                            "prob": round(float(wp), 3) if wp is not None else None,
                        }
                    )
                results.append(
                    RawSegment(
                        start_sec=max(0.0, round(float(seg.start), 3)),
                        end_sec=max(float(seg.start), round(float(seg.end), 3)),
                        text=cleaned,
                        speaker=None,
                        confidence=conf,
                        no_speech_prob=round(float(no_speech), 3) if no_speech is not None else None,
                        compression_ratio=round(float(comp_ratio), 3) if comp_ratio is not None else None,
                        words=word_list or None,
                    )
                )

            detected = getattr(info, "language", None) or lang_arg
            prob = getattr(info, "language_probability", None)
            return ASRResult(
                segments=results,
                detected_language=str(detected) if detected else None,
                language_probability=round(float(prob), 4) if prob is not None else None,
            )

        result = _execute(use_vad=True)
        if not result.segments and not cancel_check():
            result = _execute(use_vad=False)
        return result

    async def transcribe(
        self,
        wav_path: Path,
        *,
        source_language: str,
        enable_diarization: bool,
        whisper_model: str,
        cancel_check: CancelCheck,
        offline_mode: bool = False,
        progress_callback: Any | None = None,
    ) -> ASRResult:
        _ = enable_diarization
        return await asyncio.to_thread(
            self._run_whisper_sync,
            wav_path,
            task="transcribe",
            source_language=source_language,
            whisper_model=whisper_model,
            offline_mode=offline_mode,
            cancel_check=cancel_check,
            progress_callback=progress_callback,
        )

    async def translate_audio_direct(
        self,
        wav_path: Path,
        *,
        source_language: str,
        whisper_model: str,
        cancel_check: CancelCheck,
        offline_mode: bool = False,
        progress_callback: Any | None = None,
    ) -> ASRResult:
        return await asyncio.to_thread(
            self._run_whisper_sync,
            wav_path,
            task="translate",
            source_language=source_language,
            whisper_model=whisper_model,
            offline_mode=offline_mode,
            cancel_check=cancel_check,
            progress_callback=progress_callback,
        )
