from __future__ import annotations

from collections.abc import Sequence
from typing import Any


def format_srt_timestamp(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hours, rem = divmod(ms_total, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def format_vtt_timestamp(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hours, rem = divmod(ms_total, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d}.{millis:03d}"


def _format_segment_lines(
    segment: dict[str, Any],
    track: str,
    include_speakers: bool,
) -> list[str]:
    speaker = (segment.get("speaker") or "").strip()
    prefix = f"[{speaker}] " if (include_speakers and speaker) else ""
    original = (segment.get("original_text") or "").strip()
    english = (segment.get("english_text") or "").strip()

    if track == "original":
        return [f"{prefix}{original}"] if original else []
    if track == "english":
        text = english or original
        return [f"{prefix}{text}"] if text else []
    # bilingual
    lines: list[str] = []
    if original:
        lines.append(f"{prefix}{original}")
    if english and english != original:
        lines.append(english if original else f"{prefix}{english}")
    return lines


def export_segments(
    segments: Sequence[dict[str, Any]],
    fmt: str,
    track: str = "english",
    include_speakers: bool = True,
) -> tuple[str, str, str]:
    """Render transcript segments to TXT, SRT, or WebVTT.

    Returns (content, media_type, file_extension).
    """
    fmt_lower = fmt.lower().strip()
    track_lower = track.lower().strip()
    if fmt_lower not in {"txt", "srt", "vtt"}:
        raise ValueError(f"Unsupported export format: {fmt}")
    if track_lower not in {"english", "original", "bilingual"}:
        raise ValueError(f"Unsupported export track: {track}")

    if fmt_lower == "txt":
        blocks: list[str] = []
        for seg in segments:
            lines = _format_segment_lines(seg, track_lower, include_speakers)
            if lines:
                blocks.append("\n".join(lines))
        content = "\n\n".join(blocks) + ("\n" if blocks else "")
        return content, "text/plain; charset=utf-8", "txt"

    if fmt_lower == "srt":
        cues: list[str] = []
        cue_index = 1
        for seg in segments:
            lines = _format_segment_lines(seg, track_lower, include_speakers)
            if not lines:
                continue
            start_s = float(seg.get("start_sec", 0.0))
            end_s = max(start_s + 0.05, float(seg.get("end_sec", start_s)))
            cue = (
                f"{cue_index}\n"
                f"{format_srt_timestamp(start_s)} --> {format_srt_timestamp(end_s)}\n"
                + "\n".join(lines)
            )
            cues.append(cue)
            cue_index += 1
        content = "\n\n".join(cues) + ("\n" if cues else "")
        return content, "application/x-subrip; charset=utf-8", "srt"

    # WebVTT
    vtt_cues: list[str] = ["WEBVTT"]
    for seg in segments:
        lines = _format_segment_lines(seg, track_lower, include_speakers)
        if not lines:
            continue
        start_s = float(seg.get("start_sec", 0.0))
        end_s = max(start_s + 0.05, float(seg.get("end_sec", start_s)))
        vtt_cues.append(
            f"{format_vtt_timestamp(start_s)} --> {format_vtt_timestamp(end_s)}\n"
            + "\n".join(lines)
        )
    content = "\n\n".join(vtt_cues) + "\n"
    return content, "text/vtt; charset=utf-8", "vtt"
