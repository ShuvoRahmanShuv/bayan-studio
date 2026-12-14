from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.formatter import RawSegment

CancelCheck = Callable[[], bool]


class ProviderError(RuntimeError):
    """Raised when an ASR or translation provider fails or is misconfigured."""


class JobCancelledError(RuntimeError):
    """Raised cooperatively when the user cancels a running job."""


@dataclass
class ASRResult:
    segments: list[RawSegment]
    detected_language: str | None = None
    language_probability: float | None = None


class ASRProvider(ABC):
    provider_id: str

    @abstractmethod
    async def transcribe(
        self,
        wav_path: Path,
        *,
        source_language: str,
        enable_diarization: bool,
        whisper_model: str,
        cancel_check: CancelCheck,
    ) -> ASRResult:
        raise NotImplementedError


class TranslationProvider(ABC):
    provider_id: str

    @abstractmethod
    async def translate_segments(
        self,
        segments: list[RawSegment],
        *,
        source_language: str | None,
        cancel_check: CancelCheck,
        target_language: str = "en",
    ) -> list[str]:
        raise NotImplementedError
