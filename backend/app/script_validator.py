from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

# Expected primary Unicode script family per language/dialect base code.
EXPECTED_SCRIPT_BY_LANG: dict[str, str] = {
    "ar": "arabic",
    "ur": "arabic",
    "fa": "arabic",
    "ps": "arabic",
    "bn": "bengali",
    "hi": "devanagari",
    "en": "latin",
    "tr": "latin",
    "id": "latin",
    "fr": "latin",
    "es": "latin",
}

_WORD_SPLIT_RE = re.compile(r"\s+")


@dataclass(frozen=True)
class ScriptReport:
    dominant_script: str
    expected_script: str | None
    expected_ratio: float
    alpha_count: int
    script_mismatch: bool
    severe_mismatch: bool
    reason: str | None = None


@dataclass(frozen=True)
class QualityAssessment:
    uncertain: bool
    severe_corrupt: bool
    reasons: tuple[str, ...]

    @property
    def reason_text(self) -> str | None:
        return "; ".join(self.reasons) if self.reasons else None


def base_language_code(lang_code: str | None) -> str | None:
    if not lang_code:
        return None
    norm = lang_code.strip().lower()
    if norm == "auto":
        return None
    return norm.split("-")[0].split("_")[0]


def classify_char_script(ch: str) -> str | None:
    cp = ord(ch)
    if (0x0600 <= cp <= 0x06FF) or (0x0750 <= cp <= 0x077F) or (0x08A0 <= cp <= 0x08FF):
        return "arabic"
    if 0x0980 <= cp <= 0x09FF:
        return "bengali"
    if 0x0900 <= cp <= 0x097F:
        return "devanagari"
    if (0x0041 <= cp <= 0x005A) or (0x0061 <= cp <= 0x007A) or (0x00C0 <= cp <= 0x024F):
        return "latin"
    if ch.isalpha():
        return "other"
    return None


def analyze_script(text: str, lang_code: str | None) -> ScriptReport:
    counts: Counter[str] = Counter()
    for ch in text:
        sc = classify_char_script(ch)
        if sc is not None:
            counts[sc] += 1

    alpha_total = sum(counts.values())
    dominant = counts.most_common(1)[0][0] if counts else "none"
    base_lang = base_language_code(lang_code)
    expected = EXPECTED_SCRIPT_BY_LANG.get(base_lang) if base_lang else None

    if expected is None or alpha_total < 4:
        return ScriptReport(
            dominant_script=dominant,
            expected_script=expected,
            expected_ratio=1.0 if alpha_total < 4 else 0.0,
            alpha_count=alpha_total,
            script_mismatch=False,
            severe_mismatch=False,
        )

    expected_count = counts.get(expected, 0)
    ratio = expected_count / max(1, alpha_total)
    mismatch = ratio < 0.50
    severe = ratio < 0.20 and alpha_total >= 8

    reason: str | None = None
    if mismatch:
        reason = (
            f"Script mismatch: expected {expected} script for '{base_lang}', "
            f"but ASR produced primarily {dominant} ({int(ratio * 100)}% match)"
        )
    return ScriptReport(
        dominant_script=dominant,
        expected_script=expected,
        expected_ratio=round(ratio, 3),
        alpha_count=alpha_total,
        script_mismatch=mismatch,
        severe_mismatch=severe,
        reason=reason,
    )


def has_runaway_repetition(text: str) -> bool:
    tokens = [tok for tok in _WORD_SPLIT_RE.split(text.strip().lower()) if tok]
    if len(tokens) < 8:
        return False
    # Check if any single token or 2-gram dominates >= 50% of a long segment.
    most_common_word = Counter(tokens).most_common(1)[0][1]
    if most_common_word / len(tokens) >= 0.50:
        return True
    bigrams = list(zip(tokens, tokens[1:]))
    if bigrams:
        top_bg = Counter(bigrams).most_common(1)[0][1]
        if top_bg >= 4 and (top_bg * 2) / len(tokens) >= 0.55:
            return True
    return False


def assess_asr_segment(
    *,
    text: str,
    lang_code: str | None,
    confidence: float | None,
    no_speech_prob: float | None = None,
    compression_ratio: float | None = None,
) -> QualityAssessment:
    reasons: list[str] = []
    severe = False

    script_rep = analyze_script(text, lang_code)
    if script_rep.script_mismatch and script_rep.reason:
        reasons.append(script_rep.reason)
        if script_rep.severe_mismatch:
            severe = True

    if confidence is not None and confidence < 0.42:
        reasons.append(f"Low ASR confidence ({int(round(confidence * 100))}%)")
        if confidence < 0.22:
            severe = True

    if no_speech_prob is not None and no_speech_prob > 0.72:
        reasons.append(f"Possible non-speech/noise ({int(round(no_speech_prob * 100))}% no-speech)")

    if (compression_ratio is not None and compression_ratio > 2.45) or has_runaway_repetition(text):
        reasons.append("Repetitive decoder output detected")
        severe = True

    return QualityAssessment(
        uncertain=len(reasons) > 0,
        severe_corrupt=severe,
        reasons=tuple(reasons),
    )


def check_english_translation_quality(
    original_text: str,
    english_text: str,
    source_lang: str | None,
) -> tuple[bool, str | None]:
    """Flag translations that appear empty, untranslated (non-Latin leak), or repetitive."""
    orig = original_text.strip()
    en = english_text.strip()
    if not orig:
        return False, None
    if not en:
        return True, "Empty English translation"

    en_script = analyze_script(en, "en")
    base_src = base_language_code(source_lang)
    if base_src and base_src != "en" and en_script.alpha_count >= 8 and en_script.expected_ratio < 0.60:
        return (
            True,
            f"Translation retained non-English ({en_script.dominant_script}) text instead of English",
        )
    if has_runaway_repetition(en):
        return True, "Repetitive translation output detected"
    return False, None
