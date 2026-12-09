from __future__ import annotations

from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.formatter import RawSegment, strip_bidi_controls
from app.providers.base import ASRProvider, ASRResult, CancelCheck, JobCancelledError, ProviderError
from app.script_validator import base_language_code


class DeepgramASRProvider(ASRProvider):
    """Optional cloud ASR extension using Deepgram Nova-3 (Arabic dialects + word timestamps)."""

    provider_id = "deepgram"
    ENDPOINT = "https://api.deepgram.com/v1/listen"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def transcribe(
        self,
        wav_path: Path,
        *,
        source_language: str,
        enable_diarization: bool,
        whisper_model: str,
        cancel_check: CancelCheck,
    ) -> ASRResult:
        _ = whisper_model
        api_key = getattr(self.settings, "deepgram_api_key", "")
        if not api_key:
            raise ProviderError("DEEPGRAM_API_KEY is not configured in .env.")
        if cancel_check():
            raise JobCancelledError("Cancelled before Deepgram request.")

        params: dict[str, str] = {
            "model": "nova-3",
            "smart_format": "true",
            "punctuate": "true",
            "utterances": "true",
        }
        if enable_diarization:
            params["diarize"] = "true"
        base_lang = base_language_code(source_language)
        if base_lang:
            params["language"] = base_lang
        else:
            params["detect_language"] = "true"

        audio_bytes = wav_path.read_bytes()
        async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=20.0)) as client:
            resp = await client.post(
                self.ENDPOINT,
                params=params,
                headers={
                    "Authorization": f"Token {api_key}",
                    "Content-Type": "audio/wav",
                },
                content=audio_bytes,
            )

        if resp.status_code >= 400:
            raise ProviderError(f"Deepgram ASR failed ({resp.status_code}): {resp.text[:300]}")

        payload: dict[str, Any] = resp.json()
        results = payload.get("results") or {}
        utterances = results.get("utterances") or []
        segments: list[RawSegment] = []

        for utt in utterances:
            text = strip_bidi_controls(str(utt.get("transcript") or ""))
            if not text:
                continue
            words = [
                {
                    "word": str(w.get("punctuated_word") or w.get("word") or ""),
                    "start": round(float(w.get("start", 0.0)), 3),
                    "end": round(float(w.get("end", 0.0)), 3),
                    "prob": round(float(w.get("confidence", 0.0)), 3),
                }
                for w in (utt.get("words") or [])
            ]
            spk = utt.get("speaker")
            segments.append(
                RawSegment(
                    start_sec=max(0.0, round(float(utt.get("start", 0.0)), 3)),
                    end_sec=max(float(utt.get("start", 0.0)), round(float(utt.get("end", 0.0)), 3)),
                    text=text,
                    speaker=f"Speaker {spk}" if spk is not None else None,
                    confidence=round(float(utt.get("confidence", 0.0)), 3)
                    if utt.get("confidence") is not None
                    else None,
                    words=words,
                )
            )

        channels = results.get("channels") or []
        detected = channels[0].get("detected_language") if channels else base_lang
        prob = channels[0].get("language_confidence") if channels else None
        return ASRResult(
            segments=segments,
            detected_language=str(detected) if detected else base_lang,
            language_probability=round(float(prob), 4) if prob is not None else None,
        )
