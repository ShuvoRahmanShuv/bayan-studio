/**
 * Bayan Studio V9.0.0 — AI Caption Style Generator (Validated Natural-Language -> CaptionStyle)
 *
 * Strictly generates ONLY visual caption styling properties (typography, colors, gradients,
 * background box, outline, shadow, safe area, animation). Physically incapable of altering
 * transcript text, translations, or subtitle timestamps.
 */

import type { Env } from "./types";

export interface GeneratedCaptionStylePatch {
  font_family: string;
  font_size: number;
  font_weight: "normal" | "500" | "600" | "700" | "800" | "bold";
  text_color: string;
  text_gradient_enabled: boolean;
  text_gradient_start: string;
  text_gradient_end: string;
  text_gradient_angle: number;
  highlight_color: string;
  word_pill_color: string;
  secondary_color: string;
  bg_enabled: boolean;
  bg_color: string;
  bg_opacity: number;
  bg_padding_x: number;
  bg_padding_y: number;
  bg_border_radius: number;
  outline_color: string;
  outline_width: number;
  shadow_depth: number;
  alignment: "bottom" | "middle" | "top";
  position_y_pct: number;
  safe_area_pct: number;
  letter_spacing: number;
  text_transform: "none" | "uppercase" | "title";
  line_spacing: number;
  max_lines: number;
  max_width_pct: number;
  active_word_highlight: boolean;
  animation: "none" | "fade" | "pop" | "slide" | "bounce" | "scale" | "karaoke";
}

const ALLOWED_FONTS = new Set([
  "Segoe UI",
  "Plus Jakarta Sans",
  "Instrument Serif",
  "Noto Sans Bengali",
  "Noto Naskh Arabic",
  "Tahoma",
  "Arial",
  "Georgia",
  "Calibri",
  "IBM Plex Mono",
]);

const ALLOWED_ANIMATIONS = new Set(["none", "fade", "pop", "slide", "bounce", "scale", "karaoke"]);
const ALLOWED_WEIGHTS = new Set(["normal", "500", "600", "700", "800", "bold"]);
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function cleanHex(v: unknown, fallback: string): string {
  return typeof v === "string" && HEX_RE.test(v.trim()) ? v.trim().toUpperCase() : fallback;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeGeneratedStyle(raw: Record<string, unknown>, targetLang = "en"): GeneratedCaptionStylePatch {
  const isBn = targetLang.toLowerCase().startsWith("bn");
  const isAr = targetLang.toLowerCase().startsWith("ar");
  const defaultFont = isBn ? "Noto Sans Bengali" : isAr ? "Noto Naskh Arabic" : "Segoe UI";
  const fontRaw = typeof raw.font_family === "string" ? raw.font_family.trim() : defaultFont;
  const font_family = ALLOWED_FONTS.has(fontRaw) ? fontRaw : defaultFont;
  const animRaw = typeof raw.animation === "string" ? raw.animation.trim().toLowerCase() : "fade";
  const animation = (ALLOWED_ANIMATIONS.has(animRaw) ? animRaw : "fade") as GeneratedCaptionStylePatch["animation"];
  const weightRaw = typeof raw.font_weight === "string" ? raw.font_weight.trim().toLowerCase() : "700";
  const font_weight = (ALLOWED_WEIGHTS.has(weightRaw) ? weightRaw : "700") as GeneratedCaptionStylePatch["font_weight"];
  const alignRaw = typeof raw.alignment === "string" ? raw.alignment.trim().toLowerCase() : "bottom";
  const alignment = (alignRaw === "top" || alignRaw === "middle" ? alignRaw : "bottom") as "bottom" | "middle" | "top";
  const tfRaw = typeof raw.text_transform === "string" ? raw.text_transform.trim().toLowerCase() : "none";
  const text_transform = (tfRaw === "uppercase" || tfRaw === "title" ? tfRaw : "none") as "none" | "uppercase" | "title";

  return {
    font_family,
    font_size: Math.round(clampNum(raw.font_size, 26, 68, 42)),
    font_weight,
    text_color: cleanHex(raw.text_color, "#FFFFFF"),
    text_gradient_enabled: Boolean(raw.text_gradient_enabled),
    text_gradient_start: cleanHex(raw.text_gradient_start, "#FFFFFF"),
    text_gradient_end: cleanHex(raw.text_gradient_end, "#FDE68A"),
    text_gradient_angle: Math.round(clampNum(raw.text_gradient_angle, 0, 360, 90)),
    highlight_color: cleanHex(raw.highlight_color, "#FACC15"),
    word_pill_color: typeof raw.word_pill_color === "string" && HEX_RE.test(raw.word_pill_color.trim()) ? raw.word_pill_color.trim().toUpperCase() : "",
    secondary_color: cleanHex(raw.secondary_color, "#F3E7C9"),
    bg_enabled: raw.bg_enabled !== false,
    bg_color: cleanHex(raw.bg_color, "#161513"),
    bg_opacity: Math.round(clampNum(raw.bg_opacity, 0, 100, 68)),
    bg_padding_x: Math.round(clampNum(raw.bg_padding_x, 4, 36, 16)),
    bg_padding_y: Math.round(clampNum(raw.bg_padding_y, 3, 24, 8)),
    bg_border_radius: Math.round(clampNum(raw.bg_border_radius, 0, 28, 10)),
    outline_color: cleanHex(raw.outline_color, "#000000"),
    outline_width: Number(clampNum(raw.outline_width, 0, 5, 1.5).toFixed(1)),
    shadow_depth: Number(clampNum(raw.shadow_depth, 0, 6, 1.2).toFixed(1)),
    alignment,
    position_y_pct: Math.round(clampNum(raw.position_y_pct, 12, 94, alignment === "top" ? 14 : alignment === "middle" ? 50 : 87)),
    safe_area_pct: Math.round(clampNum(raw.safe_area_pct, 2, 16, 6)),
    letter_spacing: Number(clampNum(raw.letter_spacing, 0, 4, 0).toFixed(1)),
    text_transform,
    line_spacing: Number(clampNum(raw.line_spacing, 1.1, 1.55, 1.25).toFixed(2)),
    max_lines: Math.round(clampNum(raw.max_lines, 1, 3, 2)),
    max_width_pct: Math.round(clampNum(raw.max_width_pct, 52, 92, 82)),
    active_word_highlight: Boolean(raw.active_word_highlight || animation === "karaoke"),
    animation,
  };
}

/**
 * Deterministic tasteful style interpreter (zero latency, works offline or if LLM is throttled).
 */
export function deterministicStyleFromPrompt(prompt: string, targetLang = "en"): { style: GeneratedCaptionStylePatch; rationale: string } {
  const p = prompt.toLowerCase();
  const base: Record<string, unknown> = {
    font_family: targetLang.startsWith("bn") ? "Noto Sans Bengali" : targetLang.startsWith("ar") ? "Noto Naskh Arabic" : "Segoe UI",
    font_size: 42,
    font_weight: "700",
    text_color: "#FAF9F6",
    text_gradient_enabled: false,
    text_gradient_start: "#FFFFFF",
    text_gradient_end: "#FDE68A",
    text_gradient_angle: 90,
    highlight_color: "#FACC15",
    word_pill_color: "",
    secondary_color: "#E8DFC8",
    bg_enabled: true,
    bg_color: "#161513",
    bg_opacity: 66,
    bg_padding_x: 16,
    bg_padding_y: 8,
    bg_border_radius: 10,
    outline_color: "#000000",
    outline_width: 1.5,
    shadow_depth: 1.2,
    alignment: "bottom",
    position_y_pct: 87,
    safe_area_pct: 6,
    letter_spacing: 0,
    text_transform: "none",
    line_spacing: 1.26,
    max_lines: 2,
    max_width_pct: 82,
    active_word_highlight: false,
    animation: "fade",
  };

  if (/islamic|lecture|scholar|ramadan|quran|hadith|gold|amber|arabic|calligraph/.test(p)) {
    Object.assign(base, {
      font_family: targetLang.startsWith("bn") ? "Noto Sans Bengali" : "Georgia",
      text_color: "#FBF7EE",
      text_gradient_enabled: /gradient|gold/.test(p),
      text_gradient_start: "#FFF8E1",
      text_gradient_end: "#E7C46F",
      highlight_color: "#E5B95C",
      secondary_color: "#E8D5A8",
      bg_enabled: true,
      bg_color: "#13171D",
      bg_opacity: 74,
      bg_border_radius: 12,
      outline_width: 1.2,
      animation: "fade",
    });
  } else if (/cinema|film|movie|documentary|editorial|serif|warm/.test(p)) {
    Object.assign(base, {
      font_family: targetLang.startsWith("bn") ? "Noto Sans Bengali" : "Georgia",
      font_size: 38,
      font_weight: "600",
      text_color: "#F6F1E6",
      bg_enabled: !/no box|no background|transparent|clean/.test(p),
      bg_color: "#141311",
      bg_opacity: 58,
      bg_border_radius: 6,
      outline_width: 1.0,
      shadow_depth: 2.0,
      letter_spacing: 0.4,
      animation: "fade",
    });
  } else if (/tiktok|reel|short|viral|social|karaoke|energetic|bold|bounce/.test(p)) {
    Object.assign(base, {
      font_family: targetLang.startsWith("bn") ? "Noto Sans Bengali" : "Segoe UI",
      font_size: 50,
      font_weight: "800",
      text_color: "#FFFFFF",
      highlight_color: "#FACC15",
      word_pill_color: /pill|highlight box/.test(p) ? "#EC6A45" : "",
      bg_enabled: false,
      outline_width: 3.5,
      shadow_depth: 2.2,
      position_y_pct: 78,
      active_word_highlight: true,
      animation: /bounce/.test(p) ? "bounce" : /pop/.test(p) ? "pop" : "karaoke",
    });
  } else if (/podcast|interview|clean|minimal/.test(p)) {
    Object.assign(base, {
      font_size: 40,
      font_weight: "600",
      text_color: "#FFFFFF",
      bg_enabled: !/no box|transparent/.test(p),
      bg_color: "#111111",
      bg_opacity: 62,
      bg_border_radius: 14,
      outline_width: 0.8,
      shadow_depth: 1.0,
      animation: /slide/.test(p) ? "slide" : "fade",
    });
  }

  if (/emerald|green/.test(p)) {
    base.highlight_color = "#34D399";
    base.text_gradient_end = "#6EE7B7";
  }
  if (/vermilion|orange|coral|red/.test(p)) {
    base.highlight_color = "#EC6A45";
    base.text_gradient_end = "#FDBA74";
  }
  if (/blue|cyan|sky/.test(p)) {
    base.highlight_color = "#38BDF8";
    base.text_gradient_end = "#93C5FD";
  }
  if (/gradient/.test(p)) base.text_gradient_enabled = true;
  if (/no background|no box|transparent/.test(p)) base.bg_enabled = false;
  if (/uppercase|all caps/.test(p)) base.text_transform = "uppercase";
  if (/slide/.test(p)) base.animation = "slide";
  if (/bounce/.test(p)) base.animation = "bounce";
  if (/scale|zoom/.test(p)) base.animation = "scale";
  if (/pop/.test(p)) base.animation = "pop";
  if (/karaoke|word highlight/.test(p)) {
    base.animation = "karaoke";
    base.active_word_highlight = true;
  }
  if (/top/.test(p)) {
    base.alignment = "top";
    base.position_y_pct = 15;
  } else if (/center|middle/.test(p)) {
    base.alignment = "middle";
    base.position_y_pct = 50;
  }

  return {
    style: sanitizeGeneratedStyle(base, targetLang),
    rationale: "Generated a balanced, readable Bayan Studio V9 caption style from your creative direction (transcript & timestamps untouched).",
  };
}

export async function generateAiCaptionStyle(
  env: Env,
  prompt: string,
  targetLang = "en",
): Promise<{ style: GeneratedCaptionStylePatch; rationale: string; provider: string }> {
  const cleanPrompt = (prompt || "").trim().slice(0, 320);
  if (!cleanPrompt) {
    return { ...deterministicStyleFromPrompt("clean readable subtitle", targetLang), provider: "local_rules" };
  }

  const systemPrompt =
    "You are Bayan Studio's typographic caption director. Return ONLY a compact JSON object (no markdown) with keys: " +
    "font_family (one of: Segoe UI, Plus Jakarta Sans, Instrument Serif, Noto Sans Bengali, Noto Naskh Arabic, Tahoma, Arial, Georgia, Calibri), " +
    "font_size (28-58), font_weight (normal|600|700|800), text_color (#RRGGBB), text_gradient_enabled (bool), text_gradient_start (#RRGGBB), text_gradient_end (#RRGGBB), text_gradient_angle (0-360), " +
    "highlight_color (#RRGGBB), word_pill_color (#RRGGBB or empty string), secondary_color (#RRGGBB), bg_enabled (bool), bg_color (#RRGGBB), bg_opacity (0-90), bg_padding_x (8-26), bg_padding_y (4-14), bg_border_radius (0-20), " +
    "outline_color (#RRGGBB), outline_width (0-4), shadow_depth (0-4), alignment (bottom|middle|top), position_y_pct (14-90), safe_area_pct (4-12), letter_spacing (0-2), text_transform (none|uppercase|title), line_spacing (1.15-1.45), max_lines (1-2), max_width_pct (65-88), active_word_highlight (bool), animation (none|fade|pop|slide|bounce|scale|karaoke), rationale (short 1 sentence). " +
    "Prioritize tasteful editorial readability and WCAG contrast over flashy clutter.";

  // Prefer Groq fast LLM if configured, else Cloudflare Workers AI ZDR, else deterministic local interpreter
  try {
    if (env.GROQ_API_KEY?.trim()) {
      const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.GROQ_API_KEY.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Target language: ${targetLang}. Creative request: ${cleanPrompt}` },
          ],
          temperature: 0.25,
          max_tokens: 480,
          response_format: { type: "json_object" },
        }),
      });
      if (resp.ok) {
        const d = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const rawText = String(d.choices?.[0]?.message?.content || "").trim();
        const obj = JSON.parse(rawText) as Record<string, unknown>;
        return {
          style: sanitizeGeneratedStyle(obj, targetLang),
          rationale: typeof obj.rationale === "string" && obj.rationale.trim() ? obj.rationale.trim().slice(0, 180) : "AI-tailored caption design applied cleanly.",
          provider: "groq_style_ai",
        };
      }
    }
  } catch {
    /* fallback cleanly */
  }

  try {
    if (env.AI) {
      const cfResp = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Target language: ${targetLang}. Creative request: ${cleanPrompt}` },
        ],
        temperature: 0.25,
        max_tokens: 480,
      })) as { response?: unknown };
      const rawStr = typeof cfResp?.response === "string" ? cfResp.response : JSON.stringify(cfResp?.response || "");
      const m = rawStr.match(/\{[\s\S]*\}/);
      if (m) {
        const obj = JSON.parse(m[0]) as Record<string, unknown>;
        return {
          style: sanitizeGeneratedStyle(obj, targetLang),
          rationale: typeof obj.rationale === "string" && obj.rationale.trim() ? obj.rationale.trim().slice(0, 180) : "Cloudflare ZDR style direction applied cleanly.",
          provider: "cloudflare_style_ai",
        };
      }
    }
  } catch {
    /* fallback cleanly */
  }

  return { ...deterministicStyleFromPrompt(cleanPrompt, targetLang), provider: "local_rules" };
}
