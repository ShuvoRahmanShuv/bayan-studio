from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest

from app.ass_renderer import generate_ass_document
from app.audio import MediaValidationError, probe_media
from app.exporter import export_segments, format_srt_timestamp, format_vtt_timestamp
from app.formatter import (
    RawSegment,
    align_english_segments,
    is_rtl_language,
    stitch_chunk_segments,
    strip_bidi_controls,
)
from app.glossary import DEFAULT_GLOSSARY_ENTRIES, apply_glossary_post_processing
from app.model_manager import LocalModelManager, MANIFEST_FILENAME
from app.script_validator import (
    analyze_script,
    assess_asr_segment,
    check_english_translation_quality,
)
from app.style_presets import BUILTIN_PRESET_MAP
from app.subtitle_sync import (
    compute_cps,
    project_translated_word_timings,
    resegment_with_word_timings,
)

_AR_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670\u06D6-\u06ED]")
_PUNCT_RE = re.compile(r"[^\w\s\u0600-\u06FF\u0980-\u09FF]+")


def normalize_for_wer(text: str, is_arabic: bool = False) -> str:
    cleaned = strip_bidi_controls(text).lower()
    if is_arabic:
        cleaned = _AR_DIACRITICS_RE.sub("", cleaned)
        cleaned = (
            cleaned.replace("أ", "ا")
            .replace("إ", "ا")
            .replace("آ", "ا")
            .replace("ى", "ي")
            .replace("ة", "ه")
            .replace("ـ", "")
        )
    cleaned = _PUNCT_RE.sub(" ", cleaned)
    return " ".join(cleaned.split())


def levenshtein(seq_a: list[str], seq_b: list[str]) -> int:
    if not seq_a:
        return len(seq_b)
    if not seq_b:
        return len(seq_a)
    prev = list(range(len(seq_b) + 1))
    for i, item_a in enumerate(seq_a, start=1):
        curr = [i] + [0] * len(seq_b)
        for j, item_b in enumerate(seq_b, start=1):
            cost = 0 if item_a == item_b else 1
            curr[j] = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
        prev = curr
    return prev[-1]


def compute_wer_cer(reference: str, hypothesis: str, is_arabic: bool = False) -> tuple[float, float]:
    ref_norm = normalize_for_wer(reference, is_arabic=is_arabic)
    hyp_norm = normalize_for_wer(hypothesis, is_arabic=is_arabic)
    ref_words = ref_norm.split()
    hyp_words = hyp_norm.split()
    wer = levenshtein(ref_words, hyp_words) / max(1, len(ref_words))
    ref_chars = list(ref_norm.replace(" ", ""))
    hyp_chars = list(hyp_norm.replace(" ", ""))
    cer = levenshtein(ref_chars, hyp_chars) / max(1, len(ref_chars))
    return round(wer, 4), round(cer, 4)


def test_bidi_and_rtl_sanitization() -> None:
    dirty = "\ufeff\u202bالسَّلَامُ عَلَيْكُمْ\u202c   \u200fوَرَحْمَةُ اللَّهِ\u200e"
    cleaned = strip_bidi_controls(dirty)
    assert cleaned == "السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ"
    assert is_rtl_language("ar") is True
    assert is_rtl_language("ar-EG") is True
    assert is_rtl_language("ur") is True
    assert is_rtl_language("fa") is True
    assert is_rtl_language("en") is False
    assert is_rtl_language("bn") is False
    assert is_rtl_language(None) is False


def test_chunk_stitching_and_overlap_dedup() -> None:
    chunk0 = [
        RawSegment(start_sec=0.0, end_sec=10.0, text="Welcome to Damascus in historical times."),
        RawSegment(start_sec=10.5, end_sec=24.8, text="Scholars gathered in the grand library."),
    ]
    # Chunk 1 starts at 23.0s (2s overlap with chunk 0 ending at 25s)
    chunk1 = [
        RawSegment(start_sec=0.0, end_sec=1.9, text="Scholars gathered in the grand library."),
        RawSegment(
            start_sec=1.5,
            end_sec=12.0,
            text="grand library and preserved thousands of manuscripts.",
        ),
    ]
    stitched = stitch_chunk_segments([(0.0, chunk0), (23.0, chunk1)], overlap_seconds=2.0)

    assert len(stitched) == 3
    assert stitched[0].start_sec == 0.0
    assert stitched[1].end_sec == 24.8
    # Duplicate overlap segment dropped; leading repeated words trimmed on next segment.
    assert stitched[2].text == "and preserved thousands of manuscripts."
    assert stitched[2].start_sec >= stitched[1].end_sec
    assert stitched[2].end_sec == 35.0


def test_english_alignment_preserves_all_clauses() -> None:
    orig = [
        RawSegment(start_sec=0.0, end_sec=3.0, text="مرحبا بكم"),
        RawSegment(start_sec=3.2, end_sec=7.0, text="في هذا الدرس التاريخي"),
    ]
    translated = [
        RawSegment(start_sec=0.0, end_sec=2.8, text="Welcome everyone"),
        RawSegment(start_sec=3.3, end_sec=5.0, text="to this historical"),
        RawSegment(start_sec=5.1, end_sec=6.9, text="lesson today."),
    ]
    aligned = align_english_segments(orig, translated)
    assert aligned == ["Welcome everyone", "to this historical lesson today."]


def test_exporter_txt_srt_vtt_tracks() -> None:
    assert format_srt_timestamp(3661.25) == "01:01:01,250"
    assert format_vtt_timestamp(3661.25) == "01:01:01.250"

    segs = [
        {
            "start_sec": 0.5,
            "end_sec": 3.75,
            "speaker": "Speaker A",
            "original_text": "السلام عليكم ورحمة الله",
            "english_text": "Peace and mercy of God be upon you.",
        }
    ]
    txt_en, mime_txt, ext_txt = export_segments(segs, "txt", "english", include_speakers=True)
    assert ext_txt == "txt"
    assert "text/plain" in mime_txt
    assert "[Speaker A] Peace and mercy of God be upon you." in txt_en

    srt_bi, mime_srt, ext_srt = export_segments(segs, "srt", "bilingual", include_speakers=True)
    assert ext_srt == "srt"
    assert "subrip" in mime_srt
    assert "00:00:00,500 --> 00:00:03,750" in srt_bi
    assert "[Speaker A] السلام عليكم ورحمة الله\nPeace and mercy of God be upon you." in srt_bi

    vtt_orig, mime_vtt, ext_vtt = export_segments(segs, "vtt", "original", include_speakers=False)
    assert ext_vtt == "vtt"
    assert "text/vtt" in mime_vtt
    assert vtt_orig.startswith("WEBVTT\n\n00:00:00.500 --> 00:00:03.750\nالسلام عليكم ورحمة الله")


def test_wer_cer_metric_accuracy() -> None:
    wer, cer = compute_wer_cer("إبن تيمية عالمٌ كبير", "ابن تيميه عالم كبير", is_arabic=True)
    assert wer == 0.0
    assert cer == 0.0

    wer2, cer2 = compute_wer_cer("hello world today", "hello brave today", is_arabic=False)
    assert wer2 == round(1 / 3, 4)
    assert cer2 > 0.0


def test_corrupt_and_audioless_media_validation(tmp_path: Path) -> None:
    # Empty file
    empty_wav = tmp_path / "empty.wav"
    empty_wav.write_bytes(b"")
    with pytest.raises(MediaValidationError):
        probe_media(empty_wav)

    # Corrupted binary disguised as MP3
    corrupt_mp3 = tmp_path / "corrupt.mp3"
    corrupt_mp3.write_bytes(b"NOT_A_VALID_AUDIO_STREAM_0123456789" * 20)
    with pytest.raises(MediaValidationError):
        probe_media(corrupt_mp3)

    # Valid video container with ZERO audio streams
    silent_mp4 = tmp_path / "video_only.mp4"
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=160x120:d=1",
            "-an",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(silent_mp4),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0
    with pytest.raises(MediaValidationError, match="no audio track"):
        probe_media(silent_mp4)


def test_native_script_and_uncertainty_checks() -> None:
    # Proper Arabic MSA / dialect passes cleanly
    ar_ok = assess_asr_segment(
        text="ولد الإمام ابن تيمية في مدينة حران ثم انتقل إلى دمشق",
        lang_code="ar-eg",
        confidence=0.88,
    )
    assert ar_ok.uncertain is False
    assert ar_ok.severe_corrupt is False

    # Devanagari emitted for Bengali triggers severe script mismatch
    bn_bad = assess_asr_segment(
        text="आज आम्रा इतिहास अग्यान और्जनेर गुरूथ",
        lang_code="bn",
        confidence=0.72,
    )
    assert bn_bad.uncertain is True
    assert bn_bad.severe_corrupt is True
    assert bn_bad.reason_text and "Script mismatch" in bn_bad.reason_text

    # Runaway repetition triggers severe uncertainty
    rep_bad = assess_asr_segment(
        text="hello world hello world hello world hello world hello world",
        lang_code="en",
        confidence=0.90,
    )
    assert rep_bad.uncertain is True
    assert rep_bad.severe_corrupt is True

    # Untranslated Arabic leaked into English output is flagged
    tr_bad, tr_reason = check_english_translation_quality(
        "مرحبا بكم في هذا الدرس",
        "مرحبا بكم في هذا الدرس",
        "ar",
    )
    assert tr_bad is True
    assert tr_reason and "non-English" in tr_reason

    # Proper Bengali script passes
    bn_rep = analyze_script("আজ আমরা ইতিহাস ও জ্ঞান অর্জনের গুরুত্ব আলোচনা করব।", "bn")
    assert bn_rep.script_mismatch is False
    assert bn_rep.dominant_script == "bengali"


def test_model_manager_corruption_and_integrity_detection(tmp_path: Path) -> None:
    mgr = LocalModelManager(tmp_path / "models")
    spec = mgr.resolve_spec("whisper-tiny")
    mdir = mgr.model_dir(spec)

    # Not downloaded when empty (and using isolated temp models dir + checking _dir_integrity)
    state, _, _ = mgr._dir_integrity(spec, mdir)
    assert state == "not_downloaded"

    # Leftover .part file flags corrupted
    mdir.mkdir(parents=True)
    (mdir / "model.bin.part").write_bytes(b"partial")
    state, err, _ = mgr._dir_integrity(spec, mdir)
    assert state == "corrupted"
    assert err and ".part" in err
    (mdir / "model.bin.part").unlink()

    # Truncated model.bin flags corrupted
    (mdir / "config.json").write_text('{"model": "tiny"}', encoding="utf-8")
    (mdir / "tokenizer.json").write_text('{"version": "1.0"}', encoding="utf-8")
    (mdir / "vocabulary.txt").write_text("hello\n", encoding="utf-8")
    (mdir / "model.bin").write_bytes(b"too_small")
    state, err, _ = mgr._dir_integrity(spec, mdir)
    assert state == "corrupted"
    assert err and "too small" in err

    # Corrupted manifest flags corrupted
    (mdir / MANIFEST_FILENAME).write_text("{broken json", encoding="utf-8")
    state, err, _ = mgr._dir_integrity(spec, mdir)
    assert state == "corrupted"
    assert err and "manifest" in err.lower()


def test_glossary_terminology_and_hijri_correction() -> None:
    src = "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل إلى دمشق وحفظ القرآن الكريم"
    raw_mt = "The Imam was born the son of Timiyah in the city of Harran, 661 AD. Then he moved to Damascus and memorized the Holy Quran."
    fixed = apply_glossary_post_processing(
        src,
        raw_mt,
        source_lang="ar",
        target_lang="en",
        entries=DEFAULT_GLOSSARY_ENTRIES,
    )
    assert "Imam Ibn Taymiyyah was born" in fixed
    assert "661 AH" in fixed
    assert "661 AD" not in fixed
    assert "the Noble Qur'an" in fixed


def test_word_resegmentation_cps_and_ass_bilingual_karaoke() -> None:
    words = [
        {"word": f"word{i}", "start": i * 0.4, "end": i * 0.4 + 0.35, "prob": 0.95}
        for i in range(20)
    ]
    long_seg = RawSegment(
        start_sec=0.0,
        end_sec=8.0,
        text=" ".join(w["word"] for w in words),
        confidence=0.95,
        words=words,
    )
    split_segs = resegment_with_word_timings([long_seg], max_words_per_cue=8, max_duration_sec=4.0)
    assert len(split_segs) >= 3
    for i in range(1, len(split_segs)):
        assert split_segs[i].start_sec >= split_segs[i - 1].end_sec

    projected = project_translated_word_timings(0.0, 3.0, "Peace be upon you, dear friend.")
    assert len(projected) == 6
    assert projected[0]["start"] == 0.0
    assert projected[-1]["end"] == 3.0
    assert compute_cps("Hello world", 0.0, 1.0) == 11.0

    # Verify Bilingual ASS script non-overlapping margins + active-word highlighting
    bi_style = BUILTIN_PRESET_MAP["lecture_bilingual"].style.model_copy(
        update={"active_word_highlight": True, "animation": "karaoke"}
    )
    ass = generate_ass_document(
        [
            {
                "start_sec": 0.5,
                "end_sec": 3.5,
                "original_text": "ولد الإمام ابن تيمية في حران",
                "english_text": "Imam Ibn Taymiyyah was born in Harran.",
                "words": [],
            }
        ],
        bi_style,
        play_res_x=1280,
        play_res_y=720,
        source_language="ar",
        target_language="en",
    )
    assert "Style: Primary," in ass
    assert "Style: Secondary," in ass
    assert "Dialogue: 0," in ass  # Secondary Arabic RTL layer
    assert "Dialogue: 1," in ass  # Primary English karaoke layer
    assert r"\fscx108\fscy108" in ass
    assert "\u202b" in ass  # RTL embedding for Arabic line


