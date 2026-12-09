from __future__ import annotations

import re
from collections.abc import Sequence

_AR_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670\u06D6-\u06ED]")

# Built-in scholarly, historical, and Islamic terminology defaults (user can add/edit/remove in UI).
DEFAULT_GLOSSARY_ENTRIES: tuple[dict[str, object], ...] = (
    {
        "source_term": "ابن تيمية",
        "target_term": "Ibn Taymiyyah",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "son of Timiyah|Ibn Timiyah|Ibn Teniyah|Ibn Teeniyah|Ibn Taimiyah|Ibn Taymiyah",
    },
    {
        "source_term": "ابن القيم",
        "target_term": "Ibn al-Qayyim",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "son of the value|Ibn al-Qaim|Ibn Qayyim",
    },
    {
        "source_term": "حران",
        "target_term": "Harran",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "Haram|Hurrani|Haran",
    },
    {
        "source_term": "القرآن الكريم",
        "target_term": "the Noble Qur'an",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "the Holy Quran|the Holy Qur'an|the Noble Quran",
    },
    {
        "source_term": "صحيح البخاري",
        "target_term": "Sahih al-Bukhari",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "Sahih Bukhari|True Bukhari|authentic Bukhari",
    },
    {
        "source_term": "صحيح مسلم",
        "target_term": "Sahih Muslim",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "True Muslim|authentic Muslim",
    },
    {
        "source_term": "الإمام أحمد",
        "target_term": "Imam Ahmad",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "Imam Ahmed",
    },
    {
        "source_term": "السلف الصالح",
        "target_term": "the Righteous Predecessors (Salaf)",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "the righteous ancestors|the pious predecessors",
    },
    {
        "source_term": "التوحيد",
        "target_term": "Tawhid (Islamic monotheism)",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "unification|monotheism",
    },
    {
        "source_term": "السنة النبوية",
        "target_term": "the Prophetic Sunnah",
        "source_lang": "ar",
        "target_lang": "en",
        "aliases": "the prophetic year|prophetic tradition",
    },
)

_HIJRI_SOURCE_RE = re.compile(r"(للهجر[ةه]|هجر[يى]|هـ)")
_YEAR_AD_MISRENDER_RE = re.compile(
    r"\b(\d{1,4})[.,]?\s*(?:A\.?D\.?|B\.?C\.?|CE|BCE|AD\s+to\s+immigrate|for\s+immigration|of\s+immigration|to\s+immigrate|to\s+migrate)\b",
    re.IGNORECASE,
)
_STANDALONE_HIJRI_MISRENDER_RE = re.compile(
    r"\b(?:for\s+immigration|of\s+immigration|to\s+immigrate)\b",
    re.IGNORECASE,
)


def _normalize_arabic(text: str) -> str:
    cleaned = _AR_DIACRITICS_RE.sub("", text or "").lower()
    return (
        cleaned.replace("أ", "ا")
        .replace("إ", "ا")
        .replace("آ", "ا")
        .replace("ى", "ي")
        .replace("ة", "ه")
        .replace("ـ", "")
    )


def apply_glossary_post_processing(
    source_text: str,
    translated_text: str,
    *,
    source_lang: str | None,
    target_lang: str,
    entries: Sequence[dict[str, object]],
) -> str:
    """Enforce verified glossary terms and Hijri-date accuracy when source terms are present."""
    if not source_text or not translated_text:
        return translated_text

    src_base = (source_lang or "").split("-")[0].lower()
    tgt_base = (target_lang or "en").split("-")[0].lower()
    out = translated_text
    norm_src = _normalize_arabic(source_text) if src_base in {"ar", "ur", "fa", ""} else source_text.lower()

    # 1. Fix Hijri calendar mis-translations ("661 AD" / "661. For immigration" -> "661 AH")
    if tgt_base == "en" and _HIJRI_SOURCE_RE.search(source_text):
        out = _YEAR_AD_MISRENDER_RE.sub(r"\1 AH", out)
        out = _STANDALONE_HIJRI_MISRENDER_RE.sub("AH", out)

    # 2. Enforce matching glossary entries when the source segment genuinely contains the term
    for entry in entries:
        e_src_lang = str(entry.get("source_lang") or "ar").split("-")[0].lower()
        e_tgt_lang = str(entry.get("target_lang") or "en").split("-")[0].lower()
        if e_tgt_lang != tgt_base:
            continue
        if src_base and e_src_lang != "any" and e_src_lang != src_base:
            continue

        src_term = str(entry.get("source_term") or "").strip()
        tgt_term = str(entry.get("target_term") or "").strip()
        if not src_term or not tgt_term:
            continue

        norm_term = _normalize_arabic(src_term) if e_src_lang in {"ar", "ur", "fa"} else src_term.lower()
        if norm_term not in norm_src:
            continue

        # Already exact? Keep untouched.
        if re.search(re.escape(tgt_term), out, re.IGNORECASE):
            continue

        # Replace known mis-transliteration aliases cleanly.
        raw_aliases = str(entry.get("aliases") or "").strip()
        alias_list = [a.strip() for a in raw_aliases.split("|") if a.strip()]
        replaced = False
        for alias in alias_list:
            pattern = re.compile(rf"\b(?:the\s+)?{re.escape(alias)}\b", re.IGNORECASE)
            if pattern.search(out):
                out = pattern.sub(tgt_term, out, count=1)
                replaced = True
                break

        # Special clean-up for NLLB splitting "ولد الإمام ابن تيمية" -> "The Imam was born Ibn Taymiyyah"
        if replaced and tgt_term == "Ibn Taymiyyah":
            out = re.sub(
                r"\bThe\s+Imam\s+was\s+born\s+(?:the\s+)?Ibn\s+Taymiyyah\b",
                "Imam Ibn Taymiyyah was born",
                out,
                flags=re.IGNORECASE,
            )

    # Clean up accidental double spaces after replacements.
    out = re.sub(r"\s{2,}", " ", out).strip()
    out = re.sub(r"\s+([,.;:?!])", r"\1", out)
    return out
