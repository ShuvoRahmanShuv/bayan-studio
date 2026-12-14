import type { CaptionBackgroundStyle, CaptionStyle, FontOption, LanguageOption, SegmentItem, StylePresetItem } from "../types";

export const SOURCE_LANGUAGES: LanguageOption[] = [
  { code: "auto", name: "Auto-detect", native_name: "Auto", rtl: false },
  { code: "ar", name: "Arabic (MSA)", native_name: "العربية الفصحى", rtl: true },
  { code: "ar-eg", name: "Arabic (Egyptian)", native_name: "مصري", rtl: true },
  { code: "ar-gulf", name: "Arabic (Gulf / Najdi)", native_name: "خليجي", rtl: true },
  { code: "ar-lev", name: "Arabic (Levantine)", native_name: "شامي", rtl: true },
  { code: "ar-ma", name: "Arabic (Moroccan)", native_name: "مغربي", rtl: true },
  { code: "ur", name: "Urdu", native_name: "اردو", rtl: true },
  { code: "fa", name: "Persian / Farsi", native_name: "فارسی", rtl: true },
  { code: "bn", name: "Bangla", native_name: "বাংলা", rtl: false },
  { code: "tr", name: "Turkish", native_name: "Türkçe", rtl: false },
  { code: "hi", name: "Hindi", native_name: "हिन्दी", rtl: false },
  { code: "id", name: "Indonesian", native_name: "Bahasa Indonesia", rtl: false },
  { code: "en", name: "English", native_name: "English", rtl: false },
  { code: "fr", name: "French", native_name: "Français", rtl: false },
  { code: "es", name: "Spanish", native_name: "Español", rtl: false },
];

export const TARGET_LANGUAGES: LanguageOption[] = [
  { code: "en", name: "English", native_name: "English", rtl: false },
  { code: "bn", name: "Bangla", native_name: "বাংলা", rtl: false },
  { code: "ar", name: "Arabic (MSA)", native_name: "العربية", rtl: true },
  { code: "ur", name: "Urdu", native_name: "اردو", rtl: true },
  { code: "tr", name: "Turkish", native_name: "Türkçe", rtl: false },
  { code: "fr", name: "French", native_name: "Français", rtl: false },
  { code: "es", name: "Spanish", native_name: "Español", rtl: false },
  { code: "id", name: "Indonesian", native_name: "Bahasa Indonesia", rtl: false },
  { code: "hi", name: "Hindi", native_name: "हिन्दी", rtl: false },
  { code: "fa", name: "Persian", native_name: "فارسی", rtl: true },
];

export function formatTargetLanguageLabel(code: string | null | undefined): string {
  const norm = (code || "en").trim().toLowerCase().split("-")[0];
  if (norm === "bn") return "Bangla (বাংলা)";
  const found = TARGET_LANGUAGES.find((l) => l.code === norm);
  if (!found) return norm.toUpperCase();
  if (found.name.toLowerCase() === found.native_name.toLowerCase()) return found.name;
  return `${found.name} (${found.native_name})`;
}

export function formatSourceLanguageLabel(code: string | null | undefined): string {
  const norm = (code || "auto").trim().toLowerCase();
  if (norm === "auto") return "Auto Detect";
  if (norm === "bn" || norm === "bn-bd") return "Bangla (বাংলা)";
  const found = SOURCE_LANGUAGES.find((l) => l.code === norm) || SOURCE_LANGUAGES.find((l) => l.code === norm.split("-")[0]);
  if (!found) return norm.toUpperCase();
  if (found.name.toLowerCase() === found.native_name.toLowerCase()) return found.name;
  return `${found.name} (${found.native_name})`;
}

export const NLLB_LANG_CODES: Record<string, string> = {
  ar: "arb_Arab",
  "ar-eg": "arz_Arab",
  "ar-gulf": "ars_Arab",
  "ar-lev": "apc_Arab",
  "ar-ma": "ary_Arab",
  ur: "urd_Arab",
  fa: "pes_Arab",
  bn: "ben_Beng",
  tr: "tur_Latn",
  hi: "hin_Deva",
  id: "ind_Latn",
  en: "eng_Latn",
  fr: "fra_Latn",
  es: "spa_Latn",
};

export const WHISPER_LANG_MAP: Record<string, string> = {
  ar: "arabic",
  "ar-eg": "arabic",
  "ar-gulf": "arabic",
  "ar-lev": "arabic",
  "ar-ma": "arabic",
  ur: "urdu",
  fa: "persian",
  bn: "bengali",
  tr: "turkish",
  hi: "hindi",
  id: "indonesian",
  en: "english",
  fr: "french",
  es: "spanish",
};

export const RTL_LANG_CODES = new Set(["ar", "ar-eg", "ar-gulf", "ar-lev", "ar-ma", "ur", "fa"]);

export function isRtlLang(code: string | null | undefined): boolean {
  if (!code) return false;
  const norm = code.toLowerCase();
  return RTL_LANG_CODES.has(norm) || norm.startsWith("ar");
}

export const BUILTIN_FONTS: FontOption[] = [
  { id: "Segoe UI", label: "Segoe UI (Modern Clean)" },
  { id: "Noto Sans Bengali", label: "Noto Sans Bengali (Bangla Crisp)" },
  { id: "Tahoma", label: "Tahoma (Arabic / Urdu Sharp)" },
  { id: "Arial", label: "Arial (Broadcast Standard)" },
  { id: "Georgia", label: "Georgia (Editorial Serif)" },
  { id: "Calibri", label: "Calibri (Lecture Clarity)" },
  { id: "Noto Naskh Arabic", label: "Noto Naskh Arabic (Scholarly RTL)" },
];

export const DEFAULT_CAPTION_BG: CaptionBackgroundStyle = {
  bg_enabled: true,
  bg_color: "#000000",
  bg_opacity: 60,
  bg_padding_x: 14,
  bg_padding_y: 7,
  bg_border_radius: 8,
};

export interface CaptionBgPreset {
  id: string;
  label: string;
  bg: CaptionBackgroundStyle;
}

export const CAPTION_BG_PRESETS: CaptionBgPreset[] = [
  {
    id: "subtle_black",
    label: "Subtle Black",
    bg: { bg_enabled: true, bg_color: "#000000", bg_opacity: 60, bg_padding_x: 14, bg_padding_y: 7, bg_border_radius: 8 },
  },
  {
    id: "soft_pill",
    label: "Soft Pill",
    bg: { bg_enabled: true, bg_color: "#000000", bg_opacity: 72, bg_padding_x: 18, bg_padding_y: 8, bg_border_radius: 16 },
  },
  {
    id: "high_contrast",
    label: "High Contrast",
    bg: { bg_enabled: true, bg_color: "#000000", bg_opacity: 85, bg_padding_x: 16, bg_padding_y: 8, bg_border_radius: 6 },
  },
  {
    id: "cinema_carbon",
    label: "Cinema Carbon",
    bg: { bg_enabled: true, bg_color: "#161513", bg_opacity: 76, bg_padding_x: 14, bg_padding_y: 7, bg_border_radius: 8 },
  },
  {
    id: "off",
    label: "Off",
    bg: { bg_enabled: false, bg_color: "#000000", bg_opacity: 60, bg_padding_x: 14, bg_padding_y: 7, bg_border_radius: 8 },
  },
];

export function normalizeBgOpacityPct(raw: unknown, fallback = 60): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n > 0 && n <= 1) return Math.round(n * 100);
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function normalizeCaptionStyle(raw: Partial<CaptionStyle> | null | undefined): CaptionStyle {
  const base = BUILTIN_STYLE_PRESETS[0].style;
  if (!raw || typeof raw !== "object") return { ...base };
  const rawOpacity = raw.bg_opacity;
  const opacityPct =
    rawOpacity === undefined || rawOpacity === null
      ? base.bg_opacity
      : normalizeBgOpacityPct(rawOpacity, base.bg_opacity);
  const bgEnabled =
    typeof raw.bg_enabled === "boolean"
      ? raw.bg_enabled
      : opacityPct > 0;
  return {
    ...base,
    ...raw,
    bg_enabled: bgEnabled,
    bg_color: typeof raw.bg_color === "string" && raw.bg_color.trim() ? raw.bg_color : base.bg_color,
    bg_opacity: opacityPct === 0 && typeof raw.bg_enabled !== "boolean" ? 60 : opacityPct,
    bg_padding_x: Number.isFinite(Number(raw.bg_padding_x)) ? Math.max(2, Math.min(48, Math.round(Number(raw.bg_padding_x)))) : base.bg_padding_x,
    bg_padding_y: Number.isFinite(Number(raw.bg_padding_y)) ? Math.max(2, Math.min(32, Math.round(Number(raw.bg_padding_y)))) : base.bg_padding_y,
    bg_border_radius: Number.isFinite(Number(raw.bg_border_radius)) ? Math.max(0, Math.min(32, Math.round(Number(raw.bg_border_radius)))) : base.bg_border_radius,
  };
}

export function extractBgFromStyle(style: CaptionStyle): CaptionBackgroundStyle {
  const norm = normalizeCaptionStyle(style);
  return {
    bg_enabled: norm.bg_enabled,
    bg_color: norm.bg_color,
    bg_opacity: norm.bg_opacity,
    bg_padding_x: norm.bg_padding_x,
    bg_padding_y: norm.bg_padding_y,
    bg_border_radius: norm.bg_border_radius,
  };
}

export function resolveEffectiveCaptionBg(style: CaptionStyle, seg?: SegmentItem | null): CaptionBackgroundStyle {
  const globalBg = extractBgFromStyle(style);
  if (!seg?.bg_override) return globalBg;
  return {
    bg_enabled: typeof seg.bg_override.bg_enabled === "boolean" ? seg.bg_override.bg_enabled : globalBg.bg_enabled,
    bg_color: seg.bg_override.bg_color || globalBg.bg_color,
    bg_opacity: normalizeBgOpacityPct(seg.bg_override.bg_opacity, globalBg.bg_opacity),
    bg_padding_x: Number.isFinite(Number(seg.bg_override.bg_padding_x)) ? Math.max(2, Math.min(48, Math.round(Number(seg.bg_override.bg_padding_x)))) : globalBg.bg_padding_x,
    bg_padding_y: Number.isFinite(Number(seg.bg_override.bg_padding_y)) ? Math.max(2, Math.min(32, Math.round(Number(seg.bg_override.bg_padding_y)))) : globalBg.bg_padding_y,
    bg_border_radius: Number.isFinite(Number(seg.bg_override.bg_border_radius)) ? Math.max(0, Math.min(32, Math.round(Number(seg.bg_override.bg_border_radius)))) : globalBg.bg_border_radius,
  };
}

export const BUILTIN_STYLE_PRESETS: StylePresetItem[] = [
  {
    id: "youtube_clean",
    name: "YouTube Clean",
    category: "YouTube",
    description: "Crisp white subtitles over a subtle 60% translucent black panel for high legibility.",
    builtin: true,
    style: {
      preset_id: "youtube_clean",
      caption_mode: "translated",
      font_family: "Segoe UI",
      font_size: 42,
      font_weight: "bold",
      text_color: "#FFFFFF",
      highlight_color: "#FACC15",
      secondary_color: "#E2E8F0",
      bg_enabled: true,
      bg_color: "#000000",
      bg_opacity: 60,
      bg_padding_x: 14,
      bg_padding_y: 7,
      bg_border_radius: 8,
      outline_color: "#000000",
      outline_width: 1.5,
      shadow_depth: 1,
      alignment: "bottom",
      position_y_pct: 88,
      line_spacing: 1.25,
      max_lines: 2,
      max_width_pct: 82,
      active_word_highlight: false,
      animation: "fade",
    },
  },
  {
    id: "tiktok_karaoke",
    name: "TikTok Karaoke",
    category: "Short-Form",
    description: "Bold outline captions with dynamic golden active-word highlight and scale pop.",
    builtin: true,
    style: {
      preset_id: "tiktok_karaoke",
      caption_mode: "translated",
      font_family: "Segoe UI",
      font_size: 50,
      font_weight: "bold",
      text_color: "#FFFFFF",
      highlight_color: "#FACC15",
      secondary_color: "#FDE68A",
      bg_enabled: false,
      bg_color: "#000000",
      bg_opacity: 60,
      bg_padding_x: 14,
      bg_padding_y: 7,
      bg_border_radius: 8,
      outline_color: "#000000",
      outline_width: 4,
      shadow_depth: 2.5,
      alignment: "bottom",
      position_y_pct: 76,
      line_spacing: 1.18,
      max_lines: 2,
      max_width_pct: 80,
      active_word_highlight: true,
      animation: "karaoke",
    },
  },
  {
    id: "shorts_pill",
    name: "Shorts / Reels Pill",
    category: "Short-Form",
    description: "High-contrast pill box with cyan active-word accent designed for mobile vertical viewing.",
    builtin: true,
    style: {
      preset_id: "shorts_pill",
      caption_mode: "translated",
      font_family: "Segoe UI",
      font_size: 46,
      font_weight: "bold",
      text_color: "#FFFFFF",
      highlight_color: "#38BDF8",
      secondary_color: "#E0F2FE",
      bg_enabled: true,
      bg_color: "#000000",
      bg_opacity: 75,
      bg_padding_x: 18,
      bg_padding_y: 8,
      bg_border_radius: 14,
      outline_color: "#020617",
      outline_width: 1,
      shadow_depth: 1.5,
      alignment: "bottom",
      position_y_pct: 78,
      line_spacing: 1.22,
      max_lines: 2,
      max_width_pct: 78,
      active_word_highlight: true,
      animation: "pop",
    },
  },
  {
    id: "documentary_editorial",
    name: "Documentary Editorial",
    category: "Documentary",
    description: "Refined serif subtitles with cinematic drop shadow and optional background box off by default.",
    builtin: true,
    style: {
      preset_id: "documentary_editorial",
      caption_mode: "translated",
      font_family: "Georgia",
      font_size: 40,
      font_weight: "normal",
      text_color: "#F8FAFC",
      highlight_color: "#EAB308",
      secondary_color: "#E5D5B5",
      bg_enabled: false,
      bg_color: "#000000",
      bg_opacity: 60,
      bg_padding_x: 14,
      bg_padding_y: 7,
      bg_border_radius: 6,
      outline_color: "#0A0E17",
      outline_width: 2.2,
      shadow_depth: 2.5,
      alignment: "bottom",
      position_y_pct: 89,
      line_spacing: 1.3,
      max_lines: 2,
      max_width_pct: 84,
      active_word_highlight: false,
      animation: "fade",
    },
  },
  {
    id: "lecture_bilingual",
    name: "Lecture Bilingual",
    category: "Bilingual / Islamic",
    description: "Warm champagne original Arabic/Urdu RTL stacked cleanly above translated captions.",
    builtin: true,
    style: {
      preset_id: "lecture_bilingual",
      caption_mode: "bilingual",
      font_family: "Segoe UI",
      font_size: 38,
      font_weight: "bold",
      text_color: "#FFFFFF",
      highlight_color: "#FACC15",
      secondary_color: "#F3E7C9",
      bg_enabled: true,
      bg_color: "#000000",
      bg_opacity: 68,
      bg_padding_x: 16,
      bg_padding_y: 7,
      bg_border_radius: 8,
      outline_color: "#000000",
      outline_width: 1.5,
      shadow_depth: 1,
      alignment: "bottom",
      position_y_pct: 90,
      line_spacing: 1.25,
      max_lines: 2,
      max_width_pct: 88,
      active_word_highlight: false,
      animation: "none",
    },
  },
  {
    id: "educational_clarity",
    name: "Educational Clarity",
    category: "Education",
    description: "Accessible high-contrast subtitles tuned for courses, khutbahs, and long talks.",
    builtin: true,
    style: {
      preset_id: "educational_clarity",
      caption_mode: "translated",
      font_family: "Calibri",
      font_size: 42,
      font_weight: "bold",
      text_color: "#F8FAFC",
      highlight_color: "#34D399",
      secondary_color: "#D1FAE5",
      bg_enabled: true,
      bg_color: "#000000",
      bg_opacity: 72,
      bg_padding_x: 16,
      bg_padding_y: 8,
      bg_border_radius: 8,
      outline_color: "#000000",
      outline_width: 1,
      shadow_depth: 1,
      alignment: "bottom",
      position_y_pct: 88,
      line_spacing: 1.28,
      max_lines: 2,
      max_width_pct: 84,
      active_word_highlight: false,
      animation: "none",
    },
  },
];

export function getPresetStyle(presetId: string): CaptionStyle {
  const found = BUILTIN_STYLE_PRESETS.find((p) => p.id === presetId) ?? BUILTIN_STYLE_PRESETS[0];
  return normalizeCaptionStyle({ ...found.style });
}
