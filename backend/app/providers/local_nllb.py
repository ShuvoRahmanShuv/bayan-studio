from __future__ import annotations

import asyncio
import os
import re
import threading
from pathlib import Path
from typing import Any

import ctranslate2
from tokenizers import Tokenizer

from app.formatter import RawSegment, strip_bidi_controls
from app.glossary import apply_glossary_post_processing
from app.model_manager import LocalModelManager
from app.providers.base import CancelCheck, JobCancelledError, ProviderError, TranslationProvider
from app.script_validator import analyze_script, base_language_code

# Map Bayan Studio language/dialect selections to NLLB-200 FLORES-200 language tags.
NLLB_LANG_TAGS: dict[str, str] = {
    "ar": "arb_Arab",
    "ar-msa": "arb_Arab",
    "ar-eg": "arz_Arab",
    "ar-gulf": "ars_Arab",  # Najdi/Gulf Arabic (verified in NLLB-200 vocabulary)
    "ar-lev": "apc_Arab",  # North Levantine Arabic
    "ar-ma": "ary_Arab",  # Moroccan Arabic (verified in NLLB-200 vocabulary)
    "ur": "urd_Arab",
    "fa": "pes_Arab",
    "bn": "ben_Beng",
    "tr": "tur_Latn",
    "hi": "hin_Deva",
    "id": "ind_Latn",
    "fr": "fra_Latn",
    "es": "spa_Latn",
    "en": "eng_Latn",
}

TARGET_ENGLISH_TAG = "eng_Latn"

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?؟।۔])\s+")
_PUNCT_SPACE_RE = re.compile(r"\s+([,.;:?!])")
_TRANSLATOR_LOCK = threading.Lock()
_TRANSLATOR_CACHE: dict[tuple[str, str, str], tuple[ctranslate2.Translator, Tokenizer, set[str]]] = {}


def _load_nllb_bundle(
    model_dir: Path,
    device: str,
    compute_type: str,
) -> tuple[ctranslate2.Translator, Tokenizer, set[str]]:
    key = (str(model_dir), device, compute_type)
    with _TRANSLATOR_LOCK:
        cached = _TRANSLATOR_CACHE.get(key)
        if cached is not None:
            return cached

        tok_path = model_dir / "tokenizer.json"
        if not tok_path.exists():
            raise ProviderError(f"NLLB tokenizer.json missing in {model_dir}.")

        cpu_threads = max(2, min(6, (os.cpu_count() or 4)))
        translator = ctranslate2.Translator(
            str(model_dir),
            device=device,
            compute_type=compute_type,
            inter_threads=1,
            intra_threads=cpu_threads,
        )
        tokenizer = Tokenizer.from_file(str(tok_path))

        vocab_set: set[str] = set()
        vocab_txt = model_dir / "shared_vocabulary.txt"
        if vocab_txt.exists():
            vocab_set = set(vocab_txt.read_text(encoding="utf-8").splitlines())

        bundle = (translator, tokenizer, vocab_set)
        _TRANSLATOR_CACHE[key] = bundle
        return bundle


def _split_for_nllb(text: str, max_chars: int = 280) -> list[str]:
    cleaned = strip_bidi_controls(text)
    if len(cleaned) <= max_chars:
        return [cleaned] if cleaned else []

    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned) if s.strip()]
    chunks: list[str] = []
    current = ""
    for sent in sentences:
        if len(sent) > max_chars:
            if current:
                chunks.append(current)
                current = ""
            # Fallback word wrap for very long punctuation-less runs.
            words = sent.split()
            buf = ""
            for w in words:
                candidate = f"{buf} {w}".strip()
                if len(candidate) > max_chars and buf:
                    chunks.append(buf)
                    buf = w
                else:
                    buf = candidate
            if buf:
                chunks.append(buf)
        elif len(f"{current} {sent}".strip()) <= max_chars:
            current = f"{current} {sent}".strip()
        else:
            if current:
                chunks.append(current)
            current = sent
    if current:
        chunks.append(current)
    return chunks


def resolve_nllb_source_tag(
    source_language: str | None,
    sample_text: str,
    vocab: set[str],
) -> str:
    norm = (source_language or "").strip().lower()
    tag = NLLB_LANG_TAGS.get(norm)
    if tag is None:
        base = base_language_code(norm)
        tag = NLLB_LANG_TAGS.get(base or "")

    # If script in the text is Devanagari despite a Bengali/Urdu tag, choose Devanagari Hindi tag
    # only if the user explicitly wants best-effort fallback, else fall back cleanly.
    if tag is None:
        sc = analyze_script(sample_text, None).dominant_script
        if sc == "arabic":
            tag = "arb_Arab"
        elif sc == "bengali":
            tag = "ben_Beng"
        elif sc == "devanagari":
            tag = "hin_Deva"
        else:
            tag = "arb_Arab"

    if vocab and tag not in vocab:
        # Graceful fallback from regional dialect tag to MSA Arabic if vocabulary differs.
        if tag.endswith("_Arab") and "arb_Arab" in vocab:
            return "arb_Arab"
    return tag


class LocalNLLBTranslationProvider(TranslationProvider):
    """100% offline multilingual neural translation via CTranslate2 int8 NLLB-200."""

    provider_id = "local_nllb"

    def __init__(
        self,
        model_manager: LocalModelManager,
        *,
        device: str = "cpu",
        compute_type: str = "int8",
    ) -> None:
        self.model_manager = model_manager
        self.device = device
        self.compute_type = compute_type

    def _translate_sync(
        self,
        segments: list[RawSegment],
        *,
        source_language: str | None,
        target_language: str,
        translation_model_id: str,
        offline_mode: bool,
        cancel_check: CancelCheck,
        glossary_entries: list[dict[str, object]] | None = None,
        progress_callback: Any | None = None,
    ) -> list[str]:
        if not segments:
            return []
        if cancel_check():
            raise JobCancelledError("Cancelled before local neural translation.")

        model_dir = self.model_manager.ensure_model_ready_sync(
            translation_model_id,
            offline_mode=offline_mode,
            cancel_check=cancel_check,
            progress_callback=progress_callback,
        )
        translator, tokenizer, vocab = _load_nllb_bundle(
            model_dir,
            self.device,
            self.compute_type,
        )

        tgt_tag = NLLB_LANG_TAGS.get(
            (target_language or "en").strip().lower(),
            NLLB_LANG_TAGS.get(base_language_code(target_language) or "en", TARGET_ENGLISH_TAG),
        )
        if vocab and tgt_tag not in vocab:
            tgt_tag = TARGET_ENGLISH_TAG
        target_prefix = [[tgt_tag]]
        results: list[str] = []

        for idx, seg in enumerate(segments):
            if cancel_check():
                raise JobCancelledError("Cancelled during local NLLB translation.")

            raw_text = strip_bidi_controls(seg.text)
            if not raw_text:
                results.append("")
                continue

            # Guard: never convert severely script-corrupted ASR into fabricated confident translation.
            if seg.severe_corrupt:
                results.append("[Uncertain speech — review original transcript before translating]")
                continue

            src_tag = resolve_nllb_source_tag(source_language, raw_text, vocab)
            if src_tag == tgt_tag:
                results.append(raw_text)
                continue

            sub_chunks = _split_for_nllb(raw_text, max_chars=280)
            translated_parts: list[str] = []

            for sub in sub_chunks:
                if cancel_check():
                    raise JobCancelledError("Cancelled during local NLLB translation.")
                encoded = tokenizer.encode(sub, add_special_tokens=False)
                tokens = [src_tag, *encoded.tokens, "</s>"]
                batch_out = translator.translate_batch(
                    [tokens],
                    target_prefix=target_prefix,
                    beam_size=4,
                    no_repeat_ngram_size=3,
                    repetition_penalty=1.15,
                    max_decoding_length=256,
                )
                hyp_tokens = list(batch_out[0].hypotheses[0])
                if hyp_tokens and hyp_tokens[0] == tgt_tag:
                    hyp_tokens = hyp_tokens[1:]
                token_ids = [
                    tid
                    for tok in hyp_tokens
                    if (tid := tokenizer.token_to_id(tok)) is not None
                ]
                decoded = tokenizer.decode(token_ids, skip_special_tokens=True)
                decoded = _PUNCT_SPACE_RE.sub(r"\1", strip_bidi_controls(decoded))
                translated_parts.append(decoded)

            merged = " ".join(p for p in translated_parts if p).strip()
            if glossary_entries:
                merged = apply_glossary_post_processing(
                    raw_text,
                    merged,
                    source_lang=source_language,
                    target_lang=target_language,
                    entries=glossary_entries,
                )
            results.append(merged)

            if progress_callback:
                pct = int(((idx + 1) / max(1, len(segments))) * 100)
                progress_callback(pct, f"Translating locally with NLLB-200 ({idx + 1}/{len(segments)})...")

        return results

    async def translate_segments(
        self,
        segments: list[RawSegment],
        *,
        source_language: str | None,
        cancel_check: CancelCheck,
        target_language: str = "en",
        translation_model_id: str = "nllb-200-600m-int8",
        offline_mode: bool = False,
        glossary_entries: list[dict[str, object]] | None = None,
        progress_callback: Any | None = None,
    ) -> list[str]:
        return await asyncio.to_thread(
            self._translate_sync,
            segments,
            source_language=source_language,
            target_language=target_language,
            translation_model_id=translation_model_id,
            offline_mode=offline_mode,
            cancel_check=cancel_check,
            glossary_entries=glossary_entries,
            progress_callback=progress_callback,
        )
