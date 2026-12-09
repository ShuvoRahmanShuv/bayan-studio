from __future__ import annotations

import re
from typing import Any

from app.formatter import RawSegment, strip_bidi_controls

_BREAK_PUNCT = (".", "!", "?", "؟", "।", "۔", "،", ",", ";", "؛")
_STRONG_PUNCT = (".", "!", "?", "؟", "।", "۔")


def compute_cps(text: str, start_sec: float, end_sec: float) -> float:
    """Compute subtitle reading speed in characters per second (target <= 20 CPS)."""
    clean = strip_bidi_controls(text)
    dur = max(0.25, float(end_sec) - float(start_sec))
    return round(len(clean) / dur, 1)


def resegment_with_word_timings(
    segments: list[RawSegment],
    *,
    max_chars_per_cue: int = 78,
    max_words_per_cue: int = 14,
    max_duration_sec: float = 5.5,
    pause_split_sec: float = 0.45,
) -> list[RawSegment]:
    """Split overlong ASR segments at natural pauses/punctuation using word timestamps."""
    output: list[RawSegment] = []

    for seg in segments:
        words = seg.words or []
        clean_text = strip_bidi_controls(seg.text)
        if not clean_text:
            continue

        # Keep already short cues intact.
        dur = max(0.0, seg.end_sec - seg.start_sec)
        if (
            not words
            or (len(clean_text) <= max_chars_per_cue and len(words) <= max_words_per_cue and dur <= max_duration_sec)
        ):
            output.append(seg)
            continue

        buf: list[dict[str, Any]] = []

        def _flush_buf() -> None:
            if not buf:
                return
            joined = strip_bidi_controls(" ".join(str(w.get("word") or "").strip() for w in buf))
            if not joined:
                buf.clear()
                return
            s_time = max(0.0, round(float(buf[0].get("start", seg.start_sec)), 3))
            e_time = max(s_time + 0.15, round(float(buf[-1].get("end", seg.end_sec)), 3))
            probs = [float(w["prob"]) for w in buf if w.get("prob") is not None]
            avg_prob = round(sum(probs) / len(probs), 3) if probs else seg.confidence
            output.append(
                RawSegment(
                    start_sec=s_time,
                    end_sec=e_time,
                    text=joined,
                    speaker=seg.speaker,
                    confidence=avg_prob,
                    no_speech_prob=seg.no_speech_prob,
                    compression_ratio=seg.compression_ratio,
                    uncertain=seg.uncertain,
                    severe_corrupt=seg.severe_corrupt,
                    uncertainty_reason=seg.uncertainty_reason,
                    words=list(buf),
                )
            )
            buf.clear()

        for w_idx, word in enumerate(words):
            w_text = strip_bidi_controls(str(word.get("word") or ""))
            if not w_text:
                continue
            if buf:
                prev = buf[-1]
                prev_word = str(prev.get("word") or "").strip()
                gap = float(word.get("start", 0.0)) - float(prev.get("end", 0.0))
                span = float(word.get("end", 0.0)) - float(buf[0].get("start", 0.0))
                cur_chars = sum(len(str(x.get("word") or "")) + 1 for x in buf)
                remaining_after = len(words) - w_idx

                # Keep numbers bound to their following unit/calendar word (e.g. "661 للهجرة", "16 kHz")
                # and avoid creating tiny 1-2 word orphan subtitle cues.
                prev_is_number = prev_word.rstrip(".,،؛:").isdigit()
                avoid_orphan = remaining_after <= 2 and cur_chars <= max_chars_per_cue + 18

                should_split = (
                    not prev_is_number
                    and not avoid_orphan
                    and (
                        gap >= pause_split_sec
                        or (prev_word.endswith(_STRONG_PUNCT) and len(buf) >= 3)
                        or (prev_word.endswith(_BREAK_PUNCT) and (cur_chars >= max_chars_per_cue * 0.6 or span >= 3.2))
                        or (cur_chars + len(w_text) > max_chars_per_cue and len(buf) >= 3)
                        or len(buf) >= max_words_per_cue
                        or (span >= max_duration_sec and len(buf) >= 3)
                    )
                )
                if should_split:
                    _flush_buf()
            buf.append(word)

        _flush_buf()

    return enforce_clean_timing(output)


def enforce_clean_timing(
    segments: list[RawSegment],
    *,
    min_duration_sec: float = 0.75,
    min_gap_sec: float = 0.02,
) -> list[RawSegment]:
    """Prevent subtitle overlaps and enforce readable display durations."""
    if not segments:
        return []
    ordered = sorted(segments, key=lambda s: (s.start_sec, s.end_sec))
    cleaned: list[RawSegment] = []

    for idx, seg in enumerate(ordered):
        start = max(0.0, round(seg.start_sec, 3))
        end = max(start + 0.15, round(seg.end_sec, 3))

        if cleaned and start < cleaned[-1].end_sec + min_gap_sec:
            start = round(cleaned[-1].end_sec + min_gap_sec, 3)
            end = max(start + 0.15, end)

        next_start = ordered[idx + 1].start_sec if idx + 1 < len(ordered) else None
        if end - start < min_duration_sec:
            desired_end = round(start + min_duration_sec, 3)
            if next_start is not None:
                end = min(desired_end, max(start + 0.15, round(next_start - min_gap_sec, 3)))
            else:
                end = desired_end
        elif next_start is not None and end > next_start - min_gap_sec:
            end = max(start + 0.15, round(next_start - min_gap_sec, 3))

        seg.start_sec = start
        seg.end_sec = end
        cleaned.append(seg)

    return cleaned


def project_translated_word_timings(
    start_sec: float,
    end_sec: float,
    text: str,
) -> list[dict[str, object]]:
    """Project speech timing onto translated words for smooth active-word highlighting."""
    cleaned = strip_bidi_controls(text)
    tokens = [tok for tok in re.split(r"\s+", cleaned) if tok]
    if not tokens:
        return []

    start = max(0.0, float(start_sec))
    total_dur = max(0.25, float(end_sec) - start)

    weights: list[float] = []
    for tok in tokens:
        base_w = max(2.0, float(len(tok)))
        if tok.endswith(_STRONG_PUNCT):
            base_w += 3.0
        elif tok.endswith(_BREAK_PUNCT):
            base_w += 1.5
        weights.append(base_w)

    total_w = sum(weights) or 1.0
    cursor = start
    projected: list[dict[str, object]] = []

    for idx, (tok, w) in enumerate(zip(tokens, weights)):
        slice_dur = total_dur * (w / total_w)
        w_start = round(cursor, 3)
        w_end = round(start + total_dur, 3) if idx == len(tokens) - 1 else round(cursor + slice_dur, 3)
        projected.append({"word": tok, "start": w_start, "end": max(w_start + 0.04, w_end)})
        cursor += slice_dur

    return projected
