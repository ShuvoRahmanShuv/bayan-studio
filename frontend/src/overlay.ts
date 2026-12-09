import type { CaptionStyle, JobDetail, SegmentItem, WordTiming } from "./types";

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
  if (style.bg_opacity === 0 && style.outline_width > 0) {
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

function fontStackFor(family: string, isRtl: boolean): string {
  if (isRtl) {
    return `"Noto Naskh Arabic", "${family}", Tahoma, "Segoe UI", sans-serif`;
  }
  return `"${family}", "IBM Plex Sans", "Noto Sans Bengali", system-ui, sans-serif`;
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

  overlayEl.replaceChildren();
  if (!active) return null;

  const stageH = Math.max(220, stageEl.clientHeight || 360);
  const scale = stageH / 720;
  const primaryPx = Math.max(13, Math.round(style.font_size * scale));
  const secondaryPx = Math.max(11, Math.round(primaryPx * 0.86));

  // Position vertically according to position_y_pct
  overlayEl.style.maxWidth = `${style.max_width_pct}%`;
  overlayEl.style.top = "";
  overlayEl.style.bottom = "";
  overlayEl.style.transform = "";
  if (style.alignment === "top") {
    overlayEl.style.top = `${style.position_y_pct}%`;
  } else {
    overlayEl.style.bottom = `${Math.max(3, 100 - style.position_y_pct)}%`;
  }

  const origText = active.original_text.trim();
  const transText = active.english_text.trim();
  const primaryText = style.caption_mode === "original" ? origText : (transText || origText);
  const primaryIsRtl = style.caption_mode === "original" ? job.is_rtl : (transText ? job.target_is_rtl : job.is_rtl);

  const boxBg = style.bg_opacity > 0 ? hexToRgba(style.bg_color, style.bg_opacity) : "transparent";
  const boxPad = style.bg_opacity > 0 ? `${Math.max(4, Math.round(primaryPx * 0.22))}px ${Math.max(8, Math.round(primaryPx * 0.45))}px` : "0";
  const textShadow = buildTextStrokeShadow(style);

  // In bilingual mode, secondary (original source) sits cleanly ABOVE primary (translation)
  if (style.caption_mode === "bilingual" && origText && origText !== transText) {
    const secLine = document.createElement("div");
    secLine.className = "overlay-caption-line overlay-secondary";
    secLine.dir = job.is_rtl ? "rtl" : "ltr";
    secLine.style.fontFamily = fontStackFor(style.font_family, job.is_rtl);
    secLine.style.fontSize = `${secondaryPx}px`;
    secLine.style.fontWeight = style.font_weight === "bold" ? "600" : "400";
    secLine.style.color = style.secondary_color;
    secLine.style.background = boxBg;
    secLine.style.padding = boxPad;
    secLine.style.lineHeight = String(style.line_spacing);
    secLine.style.textShadow = textShadow;
    secLine.textContent = origText;
    overlayEl.appendChild(secLine);
  }

  if (primaryText) {
    const primLine = document.createElement("div");
    primLine.className = `overlay-caption-line overlay-primary anim-${style.animation}`;
    primLine.dir = primaryIsRtl ? "rtl" : "ltr";
    primLine.style.fontFamily = fontStackFor(style.font_family, primaryIsRtl);
    primLine.style.fontSize = `${primaryPx}px`;
    primLine.style.fontWeight = style.font_weight === "bold" ? "700" : "400";
    primLine.style.color = style.text_color;
    primLine.style.background = boxBg;
    primLine.style.padding = boxPad;
    primLine.style.lineHeight = String(style.line_spacing);
    primLine.style.textShadow = textShadow;

    const wantHighlight = style.active_word_highlight || style.animation === "karaoke";
    if (wantHighlight) {
      const timings =
        style.caption_mode === "original" && active.words && active.words.length > 0
          ? active.words
          : projectWordsClient(active.start_sec, active.end_sec, primaryText);

      timings.forEach((wt, idx) => {
        if (idx > 0) primLine.appendChild(document.createTextNode(" "));
        const span = document.createElement("span");
        span.textContent = wt.word;
        const isSpokenNow = currentTime >= wt.start && currentTime <= wt.end + 0.06;
        if (isSpokenNow) {
          span.className = "overlay-word-active";
          span.style.color = style.highlight_color;
          if (style.animation === "karaoke") {
            span.style.display = "inline-block";
            span.style.transform = "scale(1.07)";
          }
        }
        primLine.appendChild(span);
      });
    } else {
      primLine.textContent = primaryText;
    }

    overlayEl.appendChild(primLine);
  }

  return active;
}
