from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.formatter import RawSegment, strip_bidi_controls
from app.providers.base import ASRProvider, ASRResult, CancelCheck, JobCancelledError, ProviderError

_SENTENCE_ENDINGS = (".", "!", "?", "؟", "।", "۔")


def _group_assemblyai_words(words: list[dict[str, Any]]) -> list[RawSegment]:
    """Group AssemblyAI word timings into readable subtitle-length segments."""
    if not words:
        return []

    segments: list[RawSegment] = []
    buf: list[dict[str, Any]] = []

    def _flush() -> None:
        if not buf:
            return
        text = strip_bidi_controls(" ".join(str(w.get("text") or "").strip() for w in buf))
        if not text:
            buf.clear()
            return
        start_sec = round(float(buf[0].get("start", 0)) / 1000.0, 3)
        end_sec = round(float(buf[-1].get("end", buf[0].get("start", 0))) / 1000.0, 3)
        confs = [float(w["confidence"]) for w in buf if w.get("confidence") is not None]
        avg_conf = round(sum(confs) / len(confs), 3) if confs else None
        raw_speaker = buf[0].get("speaker")
        speaker = f"Speaker {raw_speaker}" if raw_speaker is not None else None
        segments.append(
            RawSegment(
                start_sec=max(0.0, start_sec),
                end_sec=max(start_sec, end_sec),
                text=text,
                speaker=speaker,
                confidence=avg_conf,
            )
        )
        buf.clear()

    for word in words:
        if buf:
            prev = buf[-1]
            pause_sec = (float(word.get("start", 0)) - float(prev.get("end", 0))) / 1000.0
            span_sec = (float(word.get("end", 0)) - float(buf[0].get("start", 0))) / 1000.0
            speaker_changed = word.get("speaker") != prev.get("speaker")
            prev_text = str(prev.get("text") or "").strip()
            ended_sentence = prev_text.endswith(_SENTENCE_ENDINGS)

            if speaker_changed or pause_sec >= 0.75 or (ended_sentence and len(buf) >= 3) or len(buf) >= 24 or span_sec >= 8.0:
                _flush()
        buf.append(word)

    _flush()
    return segments


class AssemblyAIProvider(ASRProvider):
    """Cloud multilingual ASR using AssemblyAI Universal v2 API with optional diarization."""

    provider_id = "assemblyai"
    BASE_URL = "https://api.assemblyai.com/v2"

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
        api_key = self.settings.assemblyai_api_key
        if not api_key:
            raise ProviderError("ASSEMBLYAI_API_KEY is not configured in .env.")
        if cancel_check():
            raise JobCancelledError("Job cancelled before AssemblyAI upload.")

        headers = {"authorization": api_key}
        async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=20.0)) as client:
            audio_bytes = wav_path.read_bytes()
            up_resp = await client.post(
                f"{self.BASE_URL}/upload",
                headers={**headers, "content-type": "application/octet-stream"},
                content=audio_bytes,
            )
            if up_resp.status_code >= 400:
                raise ProviderError(
                    f"AssemblyAI upload failed ({up_resp.status_code}): {up_resp.text[:300]}"
                )
            upload_url = up_resp.json().get("upload_url")
            if not upload_url:
                raise ProviderError("AssemblyAI upload did not return an upload_url.")

            if cancel_check():
                raise JobCancelledError("Job cancelled before creating AssemblyAI transcript.")

            body: dict[str, Any] = {
                "audio_url": upload_url,
                "speech_models": ["universal"],
                "punctuate": True,
                "format_text": True,
                "speaker_labels": bool(enable_diarization),
            }
            if source_language and source_language != "auto":
                body["language_code"] = source_language
                body["language_detection"] = False
            else:
                body["language_detection"] = True
                body["language_detection_options"] = {"code_switching": True}

            create_resp = await client.post(
                f"{self.BASE_URL}/transcript",
                headers={**headers, "content-type": "application/json"},
                json=body,
            )
            if create_resp.status_code >= 400:
                raise ProviderError(
                    f"AssemblyAI transcript start failed ({create_resp.status_code}): {create_resp.text[:300]}"
                )
            transcript_id = create_resp.json().get("id")
            if not transcript_id:
                raise ProviderError("AssemblyAI transcript response missing id.")

            poll_url = f"{self.BASE_URL}/transcript/{transcript_id}"
            for _ in range(450):
                if cancel_check():
                    raise JobCancelledError("Job cancelled while waiting for AssemblyAI.")
                await asyncio.sleep(2.0)
                poll_resp = await client.get(poll_url, headers=headers)
                if poll_resp.status_code >= 400:
                    raise ProviderError(
                        f"AssemblyAI polling failed ({poll_resp.status_code}): {poll_resp.text[:300]}"
                    )
                data = poll_resp.json()
                status = data.get("status")
                if status == "completed":
                    words = data.get("words") or []
                    segments = _group_assemblyai_words(words)
                    if not segments and data.get("text"):
                        dur = float(data.get("audio_duration") or 0.0)
                        segments = [
                            RawSegment(
                                start_sec=0.0,
                                end_sec=max(0.0, dur),
                                text=strip_bidi_controls(str(data["text"])),
                                confidence=data.get("confidence"),
                            )
                        ]
                    return ASRResult(
                        segments=segments,
                        detected_language=data.get("language_code")
                        or (None if source_language == "auto" else source_language),
                        language_probability=data.get("language_confidence"),
                    )
                if status == "error":
                    raise ProviderError(f"AssemblyAI error: {data.get('error', 'unknown error')}")

            raise ProviderError("AssemblyAI transcription timed out.")
