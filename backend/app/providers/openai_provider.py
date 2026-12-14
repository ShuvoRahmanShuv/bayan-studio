from __future__ import annotations

import json
from pathlib import Path
from typing import Any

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

_TARGET_LANG_NAMES: dict[str, str] = {
    "en": "English",
    "bn": "natural, readable Bangladeshi standard Bangla (বাংলা, bn-BD)",
    "ar": "Modern Standard Arabic (العربية الفصحى)",
    "ur": "natural Urdu (اردو)",
    "tr": "natural Turkish (Türkçe)",
    "fr": "natural French (Français)",
    "es": "natural Spanish (Español)",
    "id": "natural Indonesian (Bahasa Indonesia)",
    "hi": "natural Hindi (हिन्दी)",
    "fa": "natural Persian (فارسی)",
}


def build_translation_system_prompt(target_language: str = "en") -> str:
    norm = (target_language or "en").strip().lower().split("-")[0]
    target_desc = _TARGET_LANG_NAMES.get(norm, norm)
    extra = ""
    if norm == "bn":
        extra = (
            " Write STRICTLY in Bengali Unicode script (বাংলা). NEVER output English sentences or "
            "Hindi/Devanagari script. Use natural Bangladeshi standard Bangla suitable for video subtitles, "
            "preserving speaker tone, proper names, dates, numbers, and Islamic/scholarly terminology "
            "(e.g. ইমাম ইবনে তাইমিয়া (রহ.), সহীহ বুখারী, হাদিস, সুন্নাহ, হিজরি)."
        )
    return (
        "You are an expert multilingual subtitle translator specializing in Arabic (Modern Standard Arabic and "
        "regional dialects), Urdu, Persian, Bengali, Hindi, English, Turkish, and scholarly/historical speech. "
        f"Translate EVERY transcript segment strictly into {target_desc}.{extra} "
        "Preserve meaning, context, proper names, dates, numbers, and terminology accurately. "
        "Preserve unclear markers as [inaudible]. Never invent facts, never skip segments, and NEVER "
        "fall back to English when a non-English target language is requested. "
        "Return ONLY valid JSON of the exact shape: "
        '{"translations": [{"id": 1, "text": "..."}]}.'
    )


TRANSLATION_SYSTEM_PROMPT = build_translation_system_prompt("en")


class OpenAIASRProvider(ASRProvider):
    """Cloud ASR using OpenAI Audio Transcriptions API."""

    provider_id = "openai"
    ENDPOINT = "https://api.openai.com/v1/audio/transcriptions"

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
        _ = (enable_diarization, whisper_model)
        api_key = self.settings.openai_api_key
        if not api_key:
            raise ProviderError("OPENAI_API_KEY is not configured in .env.")
        if cancel_check():
            raise JobCancelledError("Job cancelled before OpenAI transcription.")

        headers = {"Authorization": f"Bearer {api_key}"}
        form_data: dict[str, str] = {
            "model": self.settings.openai_asr_model,
            "response_format": "verbose_json",
        }
        if source_language and source_language != "auto":
            form_data["language"] = source_language

        async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=20.0)) as client:
            with wav_path.open("rb") as fh:
                resp = await client.post(
                    self.ENDPOINT,
                    headers=headers,
                    data=form_data,
                    files={"file": (wav_path.name, fh, "audio/wav")},
                )
        if resp.status_code >= 400:
            raise ProviderError(
                f"OpenAI ASR failed ({resp.status_code}): {resp.text[:300]}"
            )

        data = resp.json()
        raw_segments = data.get("segments") or []
        segments: list[RawSegment] = []
        for seg in raw_segments:
            text = strip_bidi_controls(str(seg.get("text") or ""))
            if not text:
                continue
            segments.append(
                RawSegment(
                    start_sec=max(0.0, round(float(seg.get("start", 0.0)), 3)),
                    end_sec=max(
                        float(seg.get("start", 0.0)),
                        round(float(seg.get("end", 0.0)), 3),
                    ),
                    text=text,
                    speaker=None,
                    confidence=None,
                )
            )
        if not segments and data.get("text"):
            dur = float(data.get("duration") or 0.0)
            segments.append(
                RawSegment(
                    start_sec=0.0,
                    end_sec=max(0.0, dur),
                    text=strip_bidi_controls(str(data["text"])),
                )
            )

        detected = data.get("language") or (None if source_language == "auto" else source_language)
        return ASRResult(segments=segments, detected_language=detected)


class OpenAITranslationProvider(TranslationProvider):
    """Meaning-preserving structured English translation via OpenAI Chat Completions."""

    provider_id = "openai"
    ENDPOINT = "https://api.openai.com/v1/chat/completions"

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
        api_key = self.settings.openai_api_key
        if not api_key:
            raise ProviderError("OPENAI_API_KEY is not configured in .env.")

        norm_target = (target_language or "en").strip().lower().split("-")[0]
        sys_prompt = build_translation_system_prompt(norm_target)
        translated = ["" for _ in segments]
        batch_size = 30
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=20.0)) as client:
            for start_idx in range(0, len(segments), batch_size):
                if cancel_check():
                    raise JobCancelledError("Job cancelled during OpenAI translation.")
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
                resp = await client.post(
                    self.ENDPOINT,
                    headers=headers,
                    json={
                        "model": self.settings.openai_translate_model,
                        "temperature": 0.1,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": user_msg},
                        ],
                    },
                )
                if resp.status_code >= 400:
                    raise ProviderError(
                        f"OpenAI translation failed ({resp.status_code}): {resp.text[:300]}"
                    )
                content = (
                    resp.json()
                    .get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                )
                mapping = _parse_translation_json(content)
                for offset, seg in enumerate(batch):
                    seg_id = start_idx + offset + 1
                    translated[start_idx + offset] = mapping.get(seg_id, seg.text)

        return translated


def _parse_translation_json(raw_text: str) -> dict[int, str]:
    try:
        parsed: Any = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ProviderError("Translation model returned malformed JSON.") from exc
    items = parsed.get("translations") if isinstance(parsed, dict) else parsed
    if not isinstance(items, list):
        raise ProviderError("Translation response missing 'translations' list.")
    result: dict[int, str] = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        seg_id = item.get("id")
        translated_text = item.get("text") or item.get("translation") or item.get("english")
        if isinstance(seg_id, int) and isinstance(translated_text, str):
            result[seg_id] = strip_bidi_controls(translated_text)
    return result
