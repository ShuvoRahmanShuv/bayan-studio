from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Any

from app.formatter import is_rtl_language, strip_bidi_controls
from app.script_validator import analyze_script
from app.style_presets import CaptionStyle
from app.subtitle_sync import project_translated_word_timings


def hex_to_ass_color(hex_color: str, opacity_pct: int = 100) -> str:
    """Convert #RRGGBB + opacity (0..100) to ASS &HAABBGGRR& color string."""
    raw = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(ch * 2 for ch in raw)
    if len(raw) != 6:
        raw = "FFFFFF"
    try:
        r = int(raw[0:2], 16)
        g = int(raw[2:4], 16)
        b = int(raw[4:6], 16)
    except ValueError:
        r, g, b = 255, 255, 255

    # ASS alpha is inverted: 00 = opaque, FF = fully transparent.
    alpha = int(round((100 - max(0, min(100, opacity_pct))) * 255 / 100))
    return f"&H{alpha:02X}{b:02X}{g:02X}{r:02X}"


def format_ass_timestamp(seconds: float) -> str:
    cs_total = max(0, int(round(seconds * 100)))
    hours, rem = divmod(cs_total, 360_000)
    minutes, rem = divmod(rem, 6_000)
    secs, centis = divmod(rem, 100)
    return f"{hours}:{minutes:02d}:{secs:02d}.{centis:02d}"


def _escape_ass_text(text: str) -> str:
    cleaned = strip_bidi_controls(text)
    return cleaned.replace("\\", "\\\\").replace("{", r"\{").replace("}", r"\}")


def _wrap_text_lines(text: str, max_chars_per_line: int, max_lines: int) -> str:
    words = text.split()
    if not words:
        return ""
    joined = " ".join(words)
    if max_lines <= 1 or len(joined) <= max_chars_per_line or len(words) < 2:
        return joined
    if max_lines == 2:
        # Balanced 2-line wrap (Netflix/BBC broadcast standard): avoids 1-word orphans like "AH."
        best_split = 1
        best_score = float("inf")
        for idx in range(1, len(words)):
            left = " ".join(words[:idx])
            right = " ".join(words[idx:])
            overflow = max(0, len(left) - max_chars_per_line) + max(0, len(right) - max_chars_per_line)
            imbalance = abs(len(left) - len(right))
            orphan_penalty = 25 if (idx == len(words) - 1 and len(right) <= 6) else 0
            number_split_penalty = 20 if words[idx - 1].rstrip(".,;:").isdigit() else 0
            score = overflow * 40 + imbalance + orphan_penalty + number_split_penalty
            if score < best_score:
                best_score = score
                best_split = idx
        return r"\N".join([" ".join(words[:best_split]), " ".join(words[best_split:])])
    lines: list[str] = []
    current = ""
    for w in words:
        cand = f"{current} {w}".strip()
        if len(cand) <= max_chars_per_line or not current:
            current = cand
        else:
            lines.append(current)
            current = w
            if len(lines) >= max_lines - 1:
                break
    consumed_words = sum(len(ln.split()) for ln in lines)
    rem_words = words[consumed_words:]
    if rem_words:
        lines.append(" ".join(rem_words))
    elif current and len(lines) < max_lines:
        lines.append(current)
    return r"\N".join(lines[:max_lines])


def _choose_font_for_text(requested_font: str, sample_text: str, lang_code: str | None) -> str:
    """Guarantee complex script glyph availability (Arabic/Urdu/Persian/Bengali) in libass."""
    script_info = analyze_script(sample_text, lang_code)
    dom = script_info.dominant_script
    if dom in {"bengali", "devanagari"}:
        return "Nirmala UI"
    if dom == "arabic" or is_rtl_language(lang_code):
        if requested_font in {"Tahoma", "Segoe UI", "Arial", "Calibri"}:
            return requested_font
        return "Tahoma"
    return requested_font or "Segoe UI"


def _bidi_wrap(text: str, is_rtl: bool) -> str:
    if not text:
        return ""
    return f"\u202b{text}\u202c" if is_rtl else f"\u202a{text}\u202c"


def _compute_alignment_and_margin_v(
    style: CaptionStyle,
    play_res_y: int,
) -> tuple[int, int]:
    """Map alignment + position_y_pct into ASS numpad alignment (2=bottom, 5=mid, 8=top) & MarginV."""
    pct = max(6, min(96, style.position_y_pct))
    if style.alignment == "top":
        return 8, max(16, int(round((pct / 100.0) * play_res_y)))
    if style.alignment == "middle":
        # Bottom-anchored alignment with exact vertical offset gives deterministic placement in libass.
        margin_v = max(16, int(round(((100 - pct) / 100.0) * play_res_y)))
        return 2, margin_v
    margin_v = max(18, int(round(((100 - pct) / 100.0) * play_res_y)))
    return 2, margin_v


def generate_ass_document(
    segments: Sequence[dict[str, Any]],
    style: CaptionStyle,
    *,
    play_res_x: int = 1280,
    play_res_y: int = 720,
    source_language: str | None = None,
    target_language: str = "en",
    include_speakers: bool = False,
) -> str:
    """Compile timed segments and CaptionStyle into a UTF-8 ASS v4+ script for libass."""
    res_x = max(320, int(play_res_x))
    res_y = max(240, int(play_res_y))

    # Scale font size cleanly relative to a 1080p reference height so 720p/1080p/9:16 look consistent.
    scale_factor = min(res_x, res_y) / 720.0
    primary_size = max(18, int(round(style.font_size * scale_factor)))
    secondary_size = max(16, int(round(primary_size * 0.86)))

    sample_orig = " ".join(str(s.get("original_text") or "") for s in segments[:6])
    sample_trans = " ".join(str(s.get("english_text") or "") for s in segments[:6])

    src_rtl = is_rtl_language(source_language)
    tgt_rtl = is_rtl_language(target_language)

    primary_text_is_orig = style.caption_mode == "original"
    primary_font = _choose_font_for_text(
        style.font_family,
        sample_orig if primary_text_is_orig else sample_trans,
        source_language if primary_text_is_orig else target_language,
    )
    secondary_font = _choose_font_for_text(
        style.font_family,
        sample_orig,
        source_language,
    )

    bold_flag = -1 if style.font_weight == "bold" else 0
    margin_h = max(24, int(round(((100 - style.max_width_pct) / 200.0) * res_x)))
    ass_align, primary_margin_v = _compute_alignment_and_margin_v(style, res_y)

    # BorderStyle 3 = opaque box using OutlineColour as box fill in libass!
    use_box = bool(style.bg_enabled) and style.bg_opacity > 0
    pad_avg = (style.bg_padding_x + style.bg_padding_y) / 2.0
    box_color = hex_to_ass_color(style.bg_color, style.bg_opacity)
    box_outline_val = max(4.0, round(pad_avg * scale_factor, 1))
    plain_outline_val = round(style.outline_width * scale_factor, 2)
    plain_shadow_val = round(style.shadow_depth * scale_factor, 2)
    plain_outline_col = hex_to_ass_color(style.outline_color, 100)
    plain_back_col = hex_to_ass_color("#000000", 65)

    border_style = 3 if use_box else 1
    outline_val = box_outline_val if use_box else plain_outline_val
    shadow_val = 0.0 if use_box else plain_shadow_val
    outline_col = box_color if use_box else plain_outline_col
    back_col = box_color if use_box else plain_back_col

    primary_col = hex_to_ass_color(style.text_color, 100)
    highlight_col_inline = hex_to_ass_color(style.highlight_color, 100)
    secondary_col = hex_to_ass_color(style.secondary_color, 100)

    # Non-overlapping bilingual vertical offset: push secondary track cleanly above primary block.
    est_primary_block_h = int(round(primary_size * style.line_spacing * style.max_lines + (outline_val * 2.2 if use_box else 14)))
    if ass_align == 8:
        secondary_margin_v = primary_margin_v + est_primary_block_h + 12
    else:
        secondary_margin_v = primary_margin_v + est_primary_block_h + 14

    header_lines = [
        "[Script Info]",
        "; Generated by Bayan Studio v8.1 (libass / HarfBuzz complex shaper)",
        "ScriptType: v4.00+",
        f"PlayResX: {res_x}",
        f"PlayResY: {res_y}",
        "ScaledBorderAndShadow: yes",
        "WrapStyle: 0",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Primary,{primary_font},{primary_size},{primary_col},{highlight_col_inline},{outline_col},{back_col},"
        f"{bold_flag},0,0,0,100,100,0,0,{border_style},{outline_val},{shadow_val},{ass_align},{margin_h},{margin_h},{primary_margin_v},1",
        f"Style: PrimaryPlain,{primary_font},{primary_size},{primary_col},{highlight_col_inline},{plain_outline_col},{plain_back_col},"
        f"{bold_flag},0,0,0,100,100,0,0,1,{plain_outline_val},{plain_shadow_val},{ass_align},{margin_h},{margin_h},{primary_margin_v},1",
        f"Style: PrimaryBox,{primary_font},{primary_size},{primary_col},{highlight_col_inline},{box_color},{box_color},"
        f"{bold_flag},0,0,0,100,100,0,0,3,{box_outline_val},0.0,{ass_align},{margin_h},{margin_h},{primary_margin_v},1",
        f"Style: Secondary,{secondary_font},{secondary_size},{secondary_col},{highlight_col_inline},{outline_col},{back_col},"
        f"{bold_flag},0,0,0,100,100,0,0,{border_style},{outline_val},{shadow_val},{ass_align},{margin_h},{margin_h},{secondary_margin_v},1",
        f"Style: SecondaryPlain,{secondary_font},{secondary_size},{secondary_col},{highlight_col_inline},{plain_outline_col},{plain_back_col},"
        f"{bold_flag},0,0,0,100,100,0,0,1,{plain_outline_val},{plain_shadow_val},{ass_align},{margin_h},{margin_h},{secondary_margin_v},1",
        f"Style: SecondaryBox,{secondary_font},{secondary_size},{secondary_col},{highlight_col_inline},{box_color},{box_color},"
        f"{bold_flag},0,0,0,100,100,0,0,3,{box_outline_val},0.0,{ass_align},{margin_h},{margin_h},{secondary_margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    # Estimate max characters per line from usable horizontal pixel width.
    usable_px = max(220, res_x - 2 * margin_h)
    avg_char_px = max(10.0, primary_size * 0.52)
    max_chars_line = max(18, min(64, int(math.floor(usable_px / avg_char_px))))

    anim_prefix = ""
    if style.animation == "fade":
        anim_prefix = r"{\fad(120,100)}"
    elif style.animation == "pop":
        anim_prefix = r"{\fscx92\fscy92\t(0,115,\fscx100\fscy100)\fad(80,80)}"

    want_word_highlight = style.active_word_highlight or style.animation == "karaoke"
    events: list[str] = []

    for seg in segments:
        start_s = max(0.0, float(seg.get("start_sec", 0.0)))
        end_s = max(start_s + 0.1, float(seg.get("end_sec", start_s + 0.5)))
        speaker = (seg.get("speaker") or "").strip()
        prefix = f"[{speaker}] " if (include_speakers and speaker) else ""

        orig_raw = strip_bidi_controls(str(seg.get("original_text") or ""))
        trans_raw = strip_bidi_controls(str(seg.get("english_text") or ""))

        primary_text = orig_raw if style.caption_mode == "original" else (trans_raw or orig_raw)
        primary_rtl = src_rtl if style.caption_mode == "original" else (tgt_rtl if trans_raw else src_rtl)

        # Resolve per-segment independent background override cleanly
        seg_primary_style = "Primary"
        seg_secondary_style = "Secondary"
        seg_bg_tags = ""
        bg_ov = seg.get("bg_override")
        if isinstance(bg_ov, dict):
            ov_op = int(round(float(bg_ov.get("bg_opacity", style.bg_opacity))))
            ov_en = bool(bg_ov.get("bg_enabled", ov_op > 0)) and ov_op > 0
            if not ov_en:
                seg_primary_style = "PrimaryPlain"
                seg_secondary_style = "SecondaryPlain"
            else:
                seg_primary_style = "PrimaryBox"
                seg_secondary_style = "SecondaryBox"
                ov_col = hex_to_ass_color(str(bg_ov.get("bg_color") or style.bg_color), ov_op)
                ov_alpha = ov_col[2:4]
                ov_bgr = "&H" + ov_col[4:] + "&"
                ov_px = float(bg_ov.get("bg_padding_x", style.bg_padding_x))
                ov_py = float(bg_ov.get("bg_padding_y", style.bg_padding_y))
                ov_bord = max(4.0, round(((ov_px + ov_py) / 2.0) * scale_factor, 1))
                seg_bg_tags = f"{{\\3c{ov_bgr}\\4c{ov_bgr}\\3a&H{ov_alpha}&\\4a&H{ov_alpha}&\\bord{ov_bord}}}"

        line_prefix = f"{seg_bg_tags}{anim_prefix}"

        # 1. Primary track (with optional word-by-word active highlight)
        if primary_text:
            full_primary = f"{prefix}{primary_text}"
            if want_word_highlight and not primary_rtl:
                # Word-level karaoke highlight on LTR translated/original lines (accurate frame slices)
                word_timings = (
                    seg.get("words")
                    if (style.caption_mode == "original" and seg.get("words"))
                    else project_translated_word_timings(start_s, end_s, full_primary)
                )
                if word_timings:
                    events.extend(
                        _build_active_word_dialogues(
                            word_timings,
                            style_name=seg_primary_style,
                            base_color_ass=primary_col,
                            highlight_color_ass=highlight_col_inline,
                            max_chars_line=max_chars_line,
                            max_lines=style.max_lines,
                            pop_active=(style.animation == "karaoke"),
                        )
                    )
                else:
                    wrapped = _wrap_text_lines(_escape_ass_text(full_primary), max_chars_line, style.max_lines)
                    events.append(
                        f"Dialogue: 1,{format_ass_timestamp(start_s)},{format_ass_timestamp(end_s)},"
                        f"{seg_primary_style},,0,0,0,,{line_prefix}{_bidi_wrap(wrapped, primary_rtl)}"
                    )
            else:
                wrapped = _wrap_text_lines(_escape_ass_text(full_primary), max_chars_line, style.max_lines)
                events.append(
                    f"Dialogue: 1,{format_ass_timestamp(start_s)},{format_ass_timestamp(end_s)},"
                    f"{seg_primary_style},,0,0,0,,{line_prefix}{_bidi_wrap(wrapped, primary_rtl)}"
                )

        # 2. Secondary (Original Source) stacked cleanly above Primary in Bilingual mode
        if style.caption_mode == "bilingual" and orig_raw and orig_raw != trans_raw:
            wrapped_sec = _wrap_text_lines(
                _escape_ass_text(orig_raw),
                max(16, int(max_chars_line * 0.95)),
                style.max_lines,
            )
            events.append(
                f"Dialogue: 0,{format_ass_timestamp(start_s)},{format_ass_timestamp(end_s)},"
                f"{seg_secondary_style},,0,0,0,,{line_prefix}{_bidi_wrap(wrapped_sec, src_rtl)}"
            )

    return "\n".join(header_lines + events) + "\n"


def _build_active_word_dialogues(
    word_timings: Sequence[dict[str, Any]],
    *,
    style_name: str,
    base_color_ass: str,
    highlight_color_ass: str,
    max_chars_line: int,
    max_lines: int,
    pop_active: bool,
) -> list[str]:
    """Emit crisp non-overlapping per-word highlighted ASS Dialogue events."""
    words = [strip_bidi_controls(str(w.get("word") or "")) for w in word_timings]
    words = [w for w in words if w]
    if not words:
        return []

    # Precompute line break indices so text layout NEVER shifts between words!
    line_breaks: set[int] = set()
    cur_len = 0
    line_num = 1
    for i, w in enumerate(words):
        add_len = len(w) + (1 if cur_len > 0 else 0)
        if cur_len > 0 and cur_len + add_len > max_chars_line and line_num < max_lines:
            line_breaks.add(i)
            cur_len = len(w)
            line_num += 1
        else:
            cur_len += add_len

    # Use ASS inline BGR color tags (&HBBGGRR&) without alpha prefix
    hl_bgr = "&H" + highlight_color_ass[4:]
    base_bgr = "&H" + base_color_ass[4:]

    dialogues: list[str] = []
    count = len(word_timings)
    for active_idx in range(count):
        w_start = max(0.0, float(word_timings[active_idx].get("start", 0.0)))
        w_end = max(w_start + 0.04, float(word_timings[active_idx].get("end", w_start + 0.1)))
        if active_idx + 1 < count:
            next_start = float(word_timings[active_idx + 1].get("start", w_end))
            if next_start > w_start + 0.03:
                w_end = next_start

        parts: list[str] = []
        for idx, w in enumerate(words):
            sep = r"\N" if idx in line_breaks else (" " if idx > 0 else "")
            esc_w = _escape_ass_text(w)
            if idx == active_idx:
                if pop_active:
                    parts.append(
                        f"{sep}{{\\c{hl_bgr}\\fscx108\\fscy108}}{esc_w}{{\\c{base_bgr}\\fscx100\\fscy100}}"
                    )
                else:
                    parts.append(f"{sep}{{\\c{hl_bgr}}}{esc_w}{{\\c{base_bgr}}}")
            else:
                parts.append(f"{sep}{esc_w}")

        line_body = "".join(parts)
        dialogues.append(
            f"Dialogue: 1,{format_ass_timestamp(w_start)},{format_ass_timestamp(w_end)},"
            f"{style_name},,0,0,0,,\u202a{line_body}\u202c"
        )
    return dialogues
