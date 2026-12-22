import type { CaptionStyle, JobDetail, SegmentItem, WordTiming } from "./types";
import { normalizeCaptionStyle, resolveEffectiveCaptionBg } from "./engine/stylePresets";

function hexToRgba(hex: string, opacityPct: number): string {
  const clean = (hex || "#000000").replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2) || "00", 16) || 0;
  const g = parseInt(full.slice(2, 4) || "00", 16) || 0;
  const b = parseInt(full.slice(4, 6) || "00", 16) || 0;
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

function projectWordsClient(startSec: number, endSec: number, text: string): WordTiming[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const dur = Math.max(0.25, endSec - startSec);
  const weights = tokens.map((t) => Math.max(2, t.length) + (/[.!?؟،,]$/.test(t) ? 2.5 : 0));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = startSec;
  return tokens.map((word, idx) => {
    const span = dur * (weights[idx] / total);
    const wStart = cursor;
    const wEnd = idx === tokens.length - 1 ? startSec + dur : cursor + span;
    cursor += span;
    return { word, start: wStart, end: wEnd };
  });
}

function buildTextStrokeShadow(style: CaptionStyle): string {
  const parts: string[] = [];
  // Keep text outline/stroke and drop shadow strictly independent of Caption Background toggle/opacity
  if (style.outline_width > 0) {
    const w = Math.max(1, Math.round(style.outline_width * 0.65));
    const c = style.outline_color || "#000000";
    parts.push(
      `-${w}px -${w}px 0 ${c}`,
      `${w}px -${w}px 0 ${c}`,
      `-${w}px ${w}px 0 ${c}`,
      `${w}px ${w}px 0 ${c}`,
      `0 ${w}px 0 ${c}`,
      `0 -${w}px 0 ${c}`,
    );
  }
  if (style.shadow_depth > 0) {
    const sd = Math.round(style.shadow_depth * 1.4);
    parts.push(`0 ${sd}px ${sd * 2}px rgba(0, 0, 0, 0.78)`);
  }
  return parts.join(", ") || "none";
}

function fontStackFor(family: string, isRtl: boolean, sampleText: string): string {
  const hasBengali = /[\u0980-\u09FF]/.test(sampleText);
  if (hasBengali) {
    if (family === "Noto Sans Bengali") {
      return `"Noto Sans Bengali", "Nirmala UI", "Hind Siliguri", system-ui, sans-serif`;
    }
    return `"${family}", "Noto Sans Bengali", "Nirmala UI", "Hind Siliguri", system-ui, sans-serif`;
  }
  if (isRtl) {
    return `"Noto Naskh Arabic", "${family}", Tahoma, "Segoe UI", sans-serif`;
  }
  return `"${family}", "Instrument Sans", "Noto Sans Bengali", system-ui, sans-serif`;
}

/**
 * Render WYSIWYG synced caption overlay directly over the video stage,
 * matching ASS burn-in styling, bilingual non-overlap stacking, RTL, and active-word highlight.
 */
export function renderLiveCaptionOverlay(
  overlayEl: HTMLElement,
  stageEl: HTMLElement,
  job: JobDetail,
  style: CaptionStyle,
  currentTime: number,
): SegmentItem | null {
  const active = job.segments.find(
    (seg) => currentTime >= seg.start_sec && currentTime <= seg.end_sec + 0.05,
  ) ?? null;

  if (!active) {
    if (overlayEl.dataset.renderKey !== "none") {
      overlayEl.dataset.renderKey = "none";
      overlayEl.replaceChildren();
    }
    return null;
  }

  const normStyle = normalizeCaptionStyle(style);
  const bg = resolveEffectiveCaptionBg(normStyle, active);

  const stageH = Math.max(220, stageEl.clientHeight || 360);
  const origText = active.original_text.trim();
  const transText = active.english_text.trim();
  const primaryText = normStyle.caption_mode === "original" ? origText : (transText || origText);
  const wantHighlight = normStyle.active_word_highlight || normStyle.animation === "karaoke";
  const timings =
    primaryText && wantHighlight
      ? normStyle.caption_mode === "original" && active.words && active.words.length > 0
        ? active.words
        : projectWordsClient(active.start_sec, active.end_sec, primaryText)
      : [];
  const activeWordMask = timings
    .map((wt) => (currentTime >= wt.start && currentTime <= wt.end + 0.06 ? "1" : "0"))
    .join("");
  const renderKey = `${active.id}|${stageH}|${origText}|${transText}|${activeWordMask}|${JSON.stringify(normStyle)}|${JSON.stringify(bg)}`;
  if (overlayEl.dataset.renderKey === renderKey) {
    return active;
  }
  overlayEl.dataset.renderKey = renderKey;
  overlayEl.replaceChildren();

  const scale = stageH / 720;
  const primaryPx = Math.max(13, Math.round(normStyle.font_size * scale));
  const secondaryPx = Math.max(11, Math.round(primaryPx * 0.86));

  // Position vertically according to alignment + position_y_pct + safe-area clamping (matches Canvas MP4 & Desktop PNG bands)
  const safePct = Math.max(0, Math.min(18, normStyle.safe_area_pct ?? 6));
  const effMaxW = Math.min(100 - safePct * 2, normStyle.max_width_pct);
  overlayEl.style.maxWidth = `${Math.max(40, effMaxW)}%`;
  overlayEl.style.top = "";
  overlayEl.style.bottom = "";
  overlayEl.style.transform = "translateX(-50%)";
  if (normStyle.alignment === "top") {
    overlayEl.style.top = `${Math.max(safePct, Math.min(92, normStyle.position_y_pct))}%`;
  } else if (normStyle.alignment === "middle") {
    overlayEl.style.top = `${Math.max(8, Math.min(92, normStyle.position_y_pct))}%`;
    overlayEl.style.transform = "translate(-50%, -50%)";
  } else {
    overlayEl.style.bottom = `${Math.max(safePct, 100 - normStyle.position_y_pct)}%`;
  }

  const primaryIsRtl = normStyle.caption_mode === "original" ? job.is_rtl : (transText ? job.target_is_rtl : job.is_rtl);

  const showBg = bg.bg_enabled && bg.bg_opacity > 0;
  const boxBg = showBg ? hexToRgba(bg.bg_color, bg.bg_opacity) : "transparent";
  const padY = showBg ? Math.max(2, Math.round(bg.bg_padding_y * scale)) : 0;
  const padX = showBg ? Math.max(4, Math.round(bg.bg_padding_x * scale)) : 0;
  const boxPad = showBg ? `${padY}px ${padX}px` : "0";
  const boxRadius = showBg ? `${Math.max(0, Math.round(bg.bg_border_radius * scale))}px` : "0";
  const textShadow = buildTextStrokeShadow(normStyle);

  // In bilingual mode, secondary (original source) sits cleanly ABOVE primary (translation)
  if (normStyle.caption_mode === "bilingual" && origText && origText !== transText) {
    const secLine = document.createElement("div");
    secLine.className = "overlay-caption-line overlay-secondary";
    secLine.dir = job.is_rtl ? "rtl" : "ltr";
    secLine.lang = (job.detected_language || job.source_language || "ar").split("-")[0];
    secLine.style.fontFamily = fontStackFor(normStyle.font_family, job.is_rtl, origText);
    secLine.style.fontSize = `${secondaryPx}px`;
    secLine.style.fontWeight = normStyle.font_weight === "bold" ? "600" : "400";
    secLine.style.color = normStyle.secondary_color;
    secLine.style.background = boxBg;
    secLine.style.padding = boxPad;
    secLine.style.borderRadius = boxRadius;
    secLine.style.lineHeight = String(normStyle.line_spacing);
    secLine.style.textShadow = textShadow;
    secLine.dataset.bgEnabled = String(showBg);
    secLine.textContent = origText;
    overlayEl.appendChild(secLine);
  }

  if (primaryText) {
    const resolveWeight = (w: CaptionStyle["font_weight"]): string =>
      w === "bold" ? "700" : w === "normal" ? "400" : w || "700";
    const applyTransform = (s: string): string => {
      if (primaryIsRtl || /[\u0600-\u06FF\u0980-\u09FF]/.test(s)) return s;
      if (normStyle.text_transform === "uppercase") return s.toUpperCase();
      if (normStyle.text_transform === "title") {
        return s.replace(/\b([a-zA-Z])([a-zA-Z']*)/g, (_m, a: string, b: string) => a.toUpperCase() + b.toLowerCase());
      }
      return s;
    };
    const primLine = document.createElement("div");
    primLine.className = `overlay-caption-line overlay-primary anim-${normStyle.animation}`;
    primLine.dir = primaryIsRtl ? "rtl" : "ltr";
    primLine.lang =
      normStyle.caption_mode === "original"
        ? (job.detected_language || job.source_language || "ar").split("-")[0]
        : (job.target_language || "en").split("-")[0];
    primLine.style.fontFamily = fontStackFor(normStyle.font_family, primaryIsRtl, primaryText);
    primLine.style.fontSize = `${primaryPx}px`;
    primLine.style.fontWeight = resolveWeight(normStyle.font_weight);
    primLine.style.color = normStyle.text_color;
    if (normStyle.letter_spacing && !primaryIsRtl && !/[\u0980-\u09FF]/.test(primaryText)) {
      primLine.style.letterSpacing = `${(normStyle.letter_spacing * scale).toFixed(1)}px`;
    }
    primLine.style.background = boxBg;
    primLine.style.padding = boxPad;
    primLine.style.borderRadius = boxRadius;
    primLine.style.lineHeight = String(normStyle.line_spacing);
    primLine.style.textShadow = textShadow;
    primLine.dataset.bgEnabled = String(showBg);

    const useGradient = Boolean(normStyle.text_gradient_enabled && normStyle.text_gradient_start && normStyle.text_gradient_end);
    const applyGradToEl = (el: HTMLElement) => {
      el.style.backgroundImage = `linear-gradient(${normStyle.text_gradient_angle ?? 90}deg, ${normStyle.text_gradient_start}, ${normStyle.text_gradient_end})`;
      el.style.webkitBackgroundClip = "text";
      el.style.backgroundClip = "text";
      el.style.color = "transparent";
    };

    if (wantHighlight) {
      timings.forEach((wt, idx) => {
        if (idx > 0) primLine.appendChild(document.createTextNode(" "));
        const span = document.createElement("span");
        span.textContent = applyTransform(wt.word);
        const isSpokenNow = currentTime >= wt.start && currentTime <= wt.end + 0.06;
        if (isSpokenNow) {
          span.className = "overlay-word-active";
          span.style.color = normStyle.highlight_color;
          if (normStyle.word_pill_color) {
            span.style.background = normStyle.word_pill_color;
            span.style.padding = `${Math.max(1, Math.round(2 * scale))}px ${Math.max(3, Math.round(6 * scale))}px`;
            span.style.borderRadius = `${Math.max(3, Math.round(6 * scale))}px`;
          }
          if (normStyle.animation === "karaoke" || normStyle.animation === "bounce" || normStyle.animation === "pop") {
            span.style.display = "inline-block";
            span.style.transform = "scale(1.07)";
          }
        } else if (useGradient) {
          applyGradToEl(span);
        }
        primLine.appendChild(span);
      });
    } else if (useGradient) {
      const textWrap = document.createElement("span");
      textWrap.textContent = applyTransform(primaryText);
      applyGradToEl(textWrap);
      primLine.appendChild(textWrap);
    } else {
      primLine.textContent = applyTransform(primaryText);
    }

    overlayEl.appendChild(primLine);
  }

  return active;
}
