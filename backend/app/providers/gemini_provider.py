from __future__ import annotations

import base64
import json
from pathlib import Path

import httpx

from app.config import Settings
from app.formatter import RawSegment, strip_bidi_controls
from app.providers.base import (
    ASRProvider,
    ASRResult,
    CancelCheck,
    JobCancelledError,
    ProviderError,
    TranslationProvider,
)
from app.providers.openai_provider import build_translation_system_prompt, _parse_translation_json

_GEMINI_ASR_PROMPT = (
    "Transcribe the spoken audio accurately in its original spoken language and native script "
    "(for example, Arabic in Arabic script, Urdu in Urdu script, Bengali in Bengali script). "
    "Do not translate to English during transcription. "
    "Break the speech into natural timestamped sentence segments. "
    "Return ONLY valid JSON matching: "
    '{"detected_language": "ar", "segments": [{"start": 0.0, "end": 3.5, "speaker": null, "text": "..."}]}.'
)


class GeminiASRProvider(ASRProvider):
    """Cloud multimodal audio transcription via Google Gemini REST API."""

    provider_id = "gemini"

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
        api_key = self.settings.gemini_api_key
        if not api_key:
            raise ProviderError("GEMINI_API_KEY is not configured in .env.")
        if cancel_check():
            raise JobCancelledError("Job cancelled before Gemini audio transcription.")

        raw_bytes = wav_path.read_bytes()
        if len(raw_bytes) > 15 * 1024 * 1024:
            raise ProviderError("Audio chunk exceeds 15 MB inline limit for Gemini REST API.")

        prompt = _GEMINI_ASR_PROMPT
        if source_language and source_language != "auto":
            prompt += f" Expected spoken language ISO code: {source_language}."
        if enable_diarization:
            prompt += ' Identify distinct speakers as "Speaker A", "Speaker B", etc.'

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.gemini_model}:generateContent"
        )
        body = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {
                            "inline_data": {
                                "mime_type": "audio/wav",
                                "data": base64.b64encode(raw_bytes).decode("ascii"),
                            }
                        },
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.0,
                "responseMimeType": "application/json",
            },
        }

        async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=20.0)) as client:
            resp = await client.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=body,
            )
        if resp.status_code >= 400:
            raise ProviderError(
                f"Gemini ASR failed ({resp.status_code}): {resp.text[:300]}"
            )

        candidates = resp.json().get("candidates") or []
        parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
        raw_json = "".join(str(p.get("text") or "") for p in parts).strip()
        try:
            parsed = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise ProviderError("Gemini ASR returned malformed JSON.") from exc

        segments: list[RawSegment] = []
        for item in parsed.get("segments") or []:
            if not isinstance(item, dict):
                continue
            text = strip_bidi_controls(str(item.get("text") or ""))
            if not text:
                continue
            start_s = max(0.0, round(float(item.get("start", 0.0)), 3))
            end_s = max(start_s, round(float(item.get("end", start_s)), 3))
            speaker = item.get("speaker")
            segments.append(
                RawSegment(
                    start_sec=start_s,
                    end_sec=end_s,
                    text=text,
                    speaker=str(speaker).strip() if speaker else None,
                    confidence=None,
                )
            )

        detected = parsed.get("detected_language") or (
            None if source_language == "auto" else source_language
        )
        return ASRResult(segments=segments, detected_language=detected)


class GeminiTranslationProvider(TranslationProvider):
    """Meaning-preserving structured English translation via Google Gemini REST API."""

    provider_id = "gemini"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def translate_segments(
        self,
        segments: list[RawSegment],
        *,
        source_language: str | None,
        cancel_check: CancelCheck,
        target_language: str = "en",
    ) -> list[str]:
        if not segments:
            return []
        api_key = self.settings.gemini_api_key
        if not api_key:
            raise ProviderError("GEMINI_API_KEY is not configured in .env.")

        norm_target = (target_language or "en").strip().lower().split("-")[0]
        sys_prompt = build_translation_system_prompt(norm_target)
        translated = ["" for _ in segments]
        batch_size = 30
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.gemini_model}:generateContent"
        )

        async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=20.0)) as client:
            for start_idx in range(0, len(segments), batch_size):
                if cancel_check():
                    raise JobCancelledError("Job cancelled during Gemini translation.")
                batch = segments[start_idx : start_idx + batch_size]
                payload_items = [
                    {"id": start_idx + offset + 1, "text": seg.text}
                    for offset, seg in enumerate(batch)
                ]
                user_msg = json.dumps(
                    {
                        "source_language": source_language or "auto",
                        "target_language": norm_target,
                        "target_locale": "bn-BD" if norm_target == "bn" else norm_target,
                        "segments": payload_items,
                    },
                    ensure_ascii=False,
                )
                body = {
                    "systemInstruction": {"parts": [{"text": sys_prompt}]},
                    "contents": [{"parts": [{"text": user_msg}]}],
                    "generationConfig": {
                        "temperature": 0.1,
                        "responseMimeType": "application/json",
                    },
                }
                resp = await client.post(
                    url,
                    headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                    json=body,
                )
                if resp.status_code >= 400:
                    raise ProviderError(
                        f"Gemini translation failed ({resp.status_code}): {resp.text[:300]}"
                    )
                candidates = resp.json().get("candidates") or []
                parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
                raw_json = "".join(str(p.get("text") or "") for p in parts).strip()
                mapping = _parse_translation_json(raw_json)
                for offset, seg in enumerate(batch):
                    seg_id = start_idx + offset + 1
                    translated[start_idx + offset] = mapping.get(seg_id, seg.text)

        return translated
