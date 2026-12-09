from __future__ import annotations

import re
from dataclasses import dataclass

from app.config import RTL_LANGUAGE_CODES

# Directional formatting characters that corrupt mixed RTL/LTR subtitle editing when left stray.
_BIDI_CONTROL_RE = re.compile(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]")
_MULTI_SPACE_RE = re.compile(r"\s+")
_WORD_NORM_RE = re.compile(r"[^\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0980-\u09FF]+")


@dataclass
class RawSegment:
    start_sec: float
    end_sec: float
    text: str
    speaker: str | None = None
    confidence: float | None = None
    no_speech_prob: float | None = None
    compression_ratio: float | None = None
    uncertain: bool = False
    severe_corrupt: bool = False
    uncertainty_reason: str | None = None
    words: list[dict[str, object]] | None = None


def is_rtl_language(lang_code: str | None) -> bool:
    if not lang_code:
        return False
    base = lang_code.strip().lower().split("-")[0].split("_")[0]
    return base in RTL_LANGUAGE_CODES


def strip_bidi_controls(text: str) -> str:
    cleaned = _BIDI_CONTROL_RE.sub("", text or "")
    return _MULTI_SPACE_RE.sub(" ", cleaned).strip()


def _normalize_tokens(text: str) -> list[str]:
    norm = _WORD_NORM_RE.sub(" ", strip_bidi_controls(text).lower()).strip()
    return [tok for tok in norm.split() if tok]


def _token_overlap_ratio(left: list[str], right: list[str]) -> float:
    if not left or not right:
        return 0.0
    left_set = set(left)
    right_set = set(right)
    shared = len(left_set & right_set)
    return shared / min(len(left_set), len(right_set))


def _trim_leading_overlap_words(previous_text: str, current_text: str) -> str:
    prev_tokens = _normalize_tokens(previous_text)
    raw_words = strip_bidi_controls(current_text).split()
    curr_tokens = [_WORD_NORM_RE.sub("", w.lower()) for w in raw_words]
    if not prev_tokens or not raw_words:
        return strip_bidi_controls(current_text)

    max_k = min(8, len(prev_tokens), len(curr_tokens))
    matched = 0
    for k in range(max_k, 1, -1):
        if prev_tokens[-k:] == curr_tokens[:k]:
            matched = k
            break

    if matched > 0 and matched < len(raw_words):
        return " ".join(raw_words[matched:]).strip()
    return strip_bidi_controls(current_text)


def stitch_chunk_segments(
    chunk_results: list[tuple[float, list[RawSegment]]],
    overlap_seconds: float = 2.0,
) -> list[RawSegment]:
    """Offset chunk-local timestamps and deduplicate overlapping chunk boundaries."""
    stitched: list[RawSegment] = []

    for chunk_idx, (offset_sec, segments) in enumerate(chunk_results):
        prev_chunk_end = stitched[-1].end_sec if stitched else -1.0

        for seg in segments:
            text = strip_bidi_controls(seg.text)
            if not text:
                continue

            start = max(0.0, round(offset_sec + seg.start_sec, 3))
            end = max(start, round(offset_sec + seg.end_sec, 3))

            if chunk_idx > 0 and stitched and start < prev_chunk_end + max(0.25, overlap_seconds * 0.35):
                prev_seg = stitched[-1]
                prev_tokens = _normalize_tokens(prev_seg.text)
                curr_tokens = _normalize_tokens(text)

                if end <= prev_chunk_end + 0.35 and _token_overlap_ratio(prev_tokens, curr_tokens) >= 0.55:
                    continue

                if start < prev_chunk_end:
                    trimmed = _trim_leading_overlap_words(prev_seg.text, text)
                    if not trimmed:
                        continue
                    text = trimmed
                    start = max(start, prev_seg.end_sec)
                    end = max(start, end)

            if stitched and start < stitched[-1].start_sec:
                start = stitched[-1].start_sec
                end = max(start, end)

            shifted_words: list[dict[str, object]] | None = None
            if seg.words:
                shifted_words = []
                for w in seg.words:
                    ws = max(0.0, round(offset_sec + float(w.get("start", 0.0)), 3))
                    we = max(ws, round(offset_sec + float(w.get("end", ws)), 3))
                    shifted_words.append(
                        {
                            "word": str(w.get("word") or "").strip(),
                            "start": ws,
                            "end": we,
                            "prob": w.get("prob"),
                        }
                    )

            stitched.append(
                RawSegment(
                    start_sec=start,
                    end_sec=end,
                    text=text,
                    speaker=seg.speaker,
                    confidence=seg.confidence,
                    no_speech_prob=seg.no_speech_prob,
                    compression_ratio=seg.compression_ratio,
                    uncertain=seg.uncertain,
                    severe_corrupt=seg.severe_corrupt,
                    uncertainty_reason=seg.uncertainty_reason,
                    words=shifted_words,
                )
            )

    return stitched


def align_english_segments(
    original_segments: list[RawSegment],
    translated_segments: list[RawSegment],
) -> list[str]:
    """Align timestamped translated English segments onto original segments without dropping text."""
    if not original_segments:
        return []
    if not translated_segments:
        return ["" for _ in original_segments]

    buckets: list[list[str]] = [[] for _ in original_segments]

    for tseg in translated_segments:
        cleaned = strip_bidi_controls(tseg.text)
        if not cleaned:
            continue

        best_idx = 0
        best_overlap = -1.0
        t_mid = (tseg.start_sec + tseg.end_sec) / 2.0

        for idx, oseg in enumerate(original_segments):
            overlap = min(oseg.end_sec, tseg.end_sec) - max(oseg.start_sec, tseg.start_sec)
            if overlap > best_overlap:
                best_overlap = overlap
                best_idx = idx

        if best_overlap <= 0.0:
            best_idx = min(
                range(len(original_segments)),
                key=lambda i: abs(
                    ((original_segments[i].start_sec + original_segments[i].end_sec) / 2.0) - t_mid
                ),
            )

        buckets[best_idx].append(cleaned)

    return [" ".join(parts).strip() for parts in buckets]
