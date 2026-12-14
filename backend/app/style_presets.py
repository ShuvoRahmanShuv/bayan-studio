from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

CaptionMode = Literal["translated", "original", "bilingual"]
CaptionAlignment = Literal["bottom", "middle", "top"]
CaptionAnimation = Literal["none", "fade", "pop", "karaoke"]
FontWeight = Literal["normal", "bold"]


class CaptionStyle(BaseModel):
    preset_id: str = "youtube_clean"
    caption_mode: CaptionMode = "translated"
    font_family: str = "Segoe UI"
    font_size: int = Field(default=44, ge=16, le=120)
    font_weight: FontWeight = "bold"
    text_color: str = "#FFFFFF"
    highlight_color: str = "#FFD43B"
    secondary_color: str = "#E2E8F0"
    bg_enabled: bool = True
    bg_color: str = "#000000"
    bg_opacity: int = Field(default=60, ge=0, le=100)
    bg_padding_x: int = Field(default=14, ge=2, le=48)
    bg_padding_y: int = Field(default=7, ge=2, le=32)
    bg_border_radius: int = Field(default=8, ge=0, le=32)
    outline_color: str = "#000000"
    outline_width: float = Field(default=2.5, ge=0.0, le=10.0)
    shadow_depth: float = Field(default=1.5, ge=0.0, le=8.0)
    alignment: CaptionAlignment = "bottom"
    position_y_pct: int = Field(default=86, ge=6, le=96)
    line_spacing: float = Field(default=1.28, ge=1.0, le=2.0)
    max_lines: int = Field(default=2, ge=1, le=3)
    max_width_pct: int = Field(default=86, ge=45, le=96)
    active_word_highlight: bool = True
    animation: CaptionAnimation = "fade"


class StylePresetItem(BaseModel):
    id: str
    name: str
    category: str
    description: str
    builtin: bool = True
    style: CaptionStyle


AVAILABLE_FONT_FAMILIES: list[dict[str, str]] = [
    {"id": "Segoe UI", "label": "Segoe UI (Modern Sans — Latin & Arabic)"},
    {"id": "Tahoma", "label": "Tahoma (Crisp Subtitle — Arabic, Urdu & Persian)"},
    {"id": "Arial", "label": "Arial (Universal Broadcast Sans)"},
    {"id": "Calibri", "label": "Calibri (Clean Educational Sans)"},
    {"id": "Georgia", "label": "Georgia (Documentary Editorial Serif)"},
    {"id": "Nirmala UI", "label": "Nirmala UI (Bengali & Hindi Optimized)"},
]


BUILTIN_PRESETS: tuple[StylePresetItem, ...] = (
    StylePresetItem(
        id="youtube_clean",
        name="YouTube Clean",
        category="YouTube / Landscape",
        description="Crisp white captions over subtle translucent dark pill with smooth fade.",
        builtin=True,
        style=CaptionStyle(
            preset_id="youtube_clean",
            caption_mode="translated",
            font_family="Segoe UI",
            font_size=44,
            font_weight="bold",
            text_color="#FFFFFF",
            highlight_color="#4ADE80",
            bg_enabled=True,
            bg_color="#000000",
            bg_opacity=60,
            bg_padding_x=14,
            bg_padding_y=7,
            bg_border_radius=8,
            outline_color="#000000",
            outline_width=1.5,
            shadow_depth=1.0,
            alignment="bottom",
            position_y_pct=88,
            max_lines=2,
            max_width_pct=84,
            active_word_highlight=False,
            animation="fade",
        ),
    ),
    StylePresetItem(
        id="tiktok_karaoke",
        name="TikTok / Reels Karaoke",
        category="TikTok / Reels",
        description="Bold high-impact captions with active-word gold pop and heavy dark stroke.",
        builtin=True,
        style=CaptionStyle(
            preset_id="tiktok_karaoke",
            caption_mode="translated",
            font_family="Segoe UI",
            font_size=56,
            font_weight="bold",
            text_color="#FFFFFF",
            highlight_color="#FFD43B",
            bg_enabled=False,
            bg_color="#000000",
            bg_opacity=60,
            outline_color="#000000",
            outline_width=4.5,
            shadow_depth=2.5,
            alignment="middle",
            position_y_pct=74,
            max_lines=2,
            max_width_pct=88,
            active_word_highlight=True,
            animation="karaoke",
        ),
    ),
    StylePresetItem(
        id="shorts_pill",
        name="YouTube Shorts Box",
        category="YouTube Shorts",
        description="High-contrast dark box with vibrant mint active-word highlight in safe zone.",
        builtin=True,
        style=CaptionStyle(
            preset_id="shorts_pill",
            caption_mode="translated",
            font_family="Arial",
            font_size=52,
            font_weight="bold",
            text_color="#F8FAFC",
            highlight_color="#2DD4BF",
            bg_color="#0F172A",
            bg_opacity=84,
            outline_color="#020617",
            outline_width=1.5,
            shadow_depth=0.0,
            alignment="bottom",
            position_y_pct=78,
            max_lines=2,
            max_width_pct=88,
            active_word_highlight=True,
            animation="pop",
        ),
    ),
    StylePresetItem(
        id="documentary_editorial",
        name="Documentary Editorial",
        category="Documentary",
        description="Refined warm ivory serif typography with soft cinema shadow and zero box clutter.",
        builtin=True,
        style=CaptionStyle(
            preset_id="documentary_editorial",
            caption_mode="translated",
            font_family="Georgia",
            font_size=42,
            font_weight="normal",
            text_color="#FBF7EE",
            highlight_color="#E8C27A",
            bg_enabled=False,
            bg_color="#000000",
            bg_opacity=60,
            outline_color="#120F0A",
            outline_width=2.0,
            shadow_depth=2.5,
            alignment="bottom",
            position_y_pct=89,
            max_lines=2,
            max_width_pct=80,
            active_word_highlight=False,
            animation="fade",
        ),
    ),
    StylePresetItem(
        id="lecture_bilingual",
        name="Scholarly Lecture Bilingual",
        category="Lectures / Islamic",
        description="Non-overlapping stacked Arabic/Source RTL line cleanly above English translation.",
        builtin=True,
        style=CaptionStyle(
            preset_id="lecture_bilingual",
            caption_mode="bilingual",
            font_family="Tahoma",
            font_size=40,
            font_weight="bold",
            text_color="#FFFFFF",
            highlight_color="#F5C451",
            secondary_color="#E6D5B8",
            bg_color="#0C1118",
            bg_opacity=76,
            outline_color="#000000",
            outline_width=1.8,
            shadow_depth=1.2,
            alignment="bottom",
            position_y_pct=88,
            line_spacing=1.35,
            max_lines=2,
            max_width_pct=88,
            active_word_highlight=False,
            animation="fade",
        ),
    ),
    StylePresetItem(
        id="educational_clarity",
        name="Educational High Contrast",
        category="Educational",
        description="Maximum readability dark caption bar built for tutorials, courses, and slides.",
        builtin=True,
        style=CaptionStyle(
            preset_id="educational_clarity",
            caption_mode="translated",
            font_family="Calibri",
            font_size=46,
            font_weight="bold",
            text_color="#FFFFFF",
            highlight_color="#38BDF8",
            bg_color="#090D14",
            bg_opacity=88,
            outline_color="#000000",
            outline_width=1.0,
            shadow_depth=0.5,
            alignment="bottom",
            position_y_pct=90,
            max_lines=2,
            max_width_pct=90,
            active_word_highlight=True,
            animation="none",
        ),
    ),
)

BUILTIN_PRESET_MAP: dict[str, StylePresetItem] = {p.id: p for p in BUILTIN_PRESETS}
