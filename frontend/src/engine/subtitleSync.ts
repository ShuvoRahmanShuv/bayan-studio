import type { CaptionStyle, SegmentItem, WordTiming } from "../types";
import { BAYAN_VERSION } from "../version";
import { isRtlLang, normalizeCaptionStyle, resolveEffectiveCaptionBg } from "./stylePresets";

export function computeCps(text: string, startSec: number, endSec: number): number {
  const dur = Math.max(0.25, endSec - startSec);
  const chars = (text || "").trim().length;
  return Math.round((chars / dur) * 10) / 10;
}

export function projectWordTimings(startSec: number, endSec: number, text: string): WordTiming[] {
  const words = (text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const totalDur = Math.max(0.2, endSec - startSec);
  const weights = words.map((w) => Math.max(2, w.length) + (/[.,!?;:]$/.test(w) ? 2.5 : 0));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const out: WordTiming[] = [];
  let cursor = startSec;
  for (let i = 0; i < words.length; i++) {
    const share = (weights[i] / sumW) * totalDur;
    const wEnd = i === words.length - 1 ? endSec : Math.round((cursor + share) * 1000) / 1000;
    out.push({
      word: words[i],
      start: Math.round(cursor * 1000) / 1000,
      end: Math.max(cursor + 0.04, wEnd),
      prob: null,
    });
    cursor = wEnd;
  }
  return out;
}

/**
 * Preserve original ASR word-level timestamps when editing translation text or adjusting
 * segment start/end boundaries; only re-project when spoken tokens actually change.
 */
export function preserveOrRescaleWordTimings(
  prevWords: WordTiming[],
  prevOriginalText: string,
  nextOriginalText: string,
  prevStart: number,
  prevEnd: number,
  nextStart: number,
  nextEnd: number,
): WordTiming[] {
  const cleanPrev = (prevOriginalText || "").replace(/\s+/g, " ").trim();
  const cleanNext = (nextOriginalText || "").replace(/\s+/g, " ").trim();
  if (cleanPrev === cleanNext && Array.isArray(prevWords) && prevWords.length > 0) {
    if (Math.abs(prevStart - nextStart) < 0.001 && Math.abs(prevEnd - nextEnd) < 0.001) {
      return prevWords.map((w) => ({ ...w }));
    }
    const oldDur = Math.max(0.1, prevEnd - prevStart);
    const newDur = Math.max(0.2, nextEnd - nextStart);
    const scale = newDur / oldDur;
    let cursor = nextStart;
    return prevWords.map((w, idx) => {
      const relStart = Math.max(0, w.start - prevStart);
      const relEnd = Math.max(relStart + 0.03, w.end - prevStart);
      const mappedStart = Math.max(cursor, Math.round((nextStart + relStart * scale) * 1000) / 1000);
      const mappedEnd =
        idx === prevWords.length - 1
          ? Math.max(mappedStart + 0.03, Math.round(nextEnd * 1000) / 1000)
          : Math.min(nextEnd, Math.max(mappedStart + 0.03, Math.round((nextStart + relEnd * scale) * 1000) / 1000));
      cursor = mappedEnd;
      return { ...w, start: mappedStart, end: mappedEnd };
    });
  }
  return projectWordTimings(nextStart, nextEnd, nextOriginalText);
}

/**
 * Preserve manually edited segments when other regions of a project are re-processed.
 */
export function mergePreservingManualEdits(
  existing: SegmentItem[],
  regenerated: Array<Omit<SegmentItem, "id">>,
): Array<Omit<SegmentItem, "id">> {
  const manual = existing.filter((s) => s.edited);
  if (!manual.length) return regenerated;

  const overlapsManual = (cand: Omit<SegmentItem, "id">): boolean => {
    const cDur = Math.max(0.1, cand.end_sec - cand.start_sec);
    for (const m of manual) {
      const ov = Math.min(cand.end_sec, m.end_sec) - Math.max(cand.start_sec, m.start_sec);
      if (ov > 0 && (ov / cDur >= 0.4 || ov / Math.max(0.1, m.end_sec - m.start_sec) >= 0.4)) {
        return true;
      }
    }
    return false;
  };

  const keptFresh = regenerated.filter((cand) => !overlapsManual(cand));
  const keptManual: Array<Omit<SegmentItem, "id">> = manual.map(({ id: _id, ...rest }) => ({ ...rest }));
  const merged = [...keptFresh, ...keptManual].sort((a, b) => a.start_sec - b.start_sec);

  // Enforce non-overlapping order while leaving manually edited boundaries intact
  for (let i = 1; i < merged.length; i++) {
    if (merged[i].start_sec < merged[i - 1].end_sec) {
      if (!merged[i].edited) {
        merged[i].start_sec = merged[i - 1].end_sec;
        if (merged[i].end_sec <= merged[i].start_sec + 0.25) {
          merged[i].end_sec = Math.round((merged[i].start_sec + 0.4) * 1000) / 1000;
        }
      } else if (!merged[i - 1].edited) {
        merged[i - 1].end_sec = Math.max(merged[i - 1].start_sec + 0.25, merged[i].start_sec);
      }
    }
  }
  return merged.map((seg, idx) => ({ ...seg, seq: idx + 1 }));
}

export interface TimingAuditReport {
  segmentCount: number;
  invalidTimestamps: number;
  overlaps: number;
  highCpsCount: number;
  maxCps: number;
  nonMonotonicWords: number;
  passed: boolean;
}

export function auditSubtitleTiming(segments: Array<Pick<SegmentItem, "start_sec" | "end_sec" | "original_text" | "english_text" | "words">>): TimingAuditReport {
  let invalidTimestamps = 0;
  let overlaps = 0;
  let highCpsCount = 0;
  let maxCps = 0;
  let nonMonotonicWords = 0;

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (!Number.isFinite(s.start_sec) || !Number.isFinite(s.end_sec) || s.start_sec < 0 || s.end_sec <= s.start_sec) {
      invalidTimestamps++;
    }
    if (i > 0 && s.start_sec < segments[i - 1].end_sec - 0.005) {
      overlaps++;
    }
    const cps = computeCps(s.english_text || s.original_text, s.start_sec, s.end_sec);
    if (cps > maxCps) maxCps = cps;
    if (cps > 24) highCpsCount++;

    let prevW = s.start_sec - 0.5;
    for (const w of s.words || []) {
      if (w.end < w.start || w.start < prevW - 0.25) {
        nonMonotonicWords++;
      }
      prevW = w.start;
    }
  }

  return {
    segmentCount: segments.length,
    invalidTimestamps,
    overlaps,
    highCpsCount,
    maxCps,
    nonMonotonicWords,
    passed: invalidTimestamps === 0 && overlaps === 0 && nonMonotonicWords === 0,
  };
}

export function wrapBalancedLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const rawParagraphs = (text || "")
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!rawParagraphs.length) return [];
  if (rawParagraphs.length > 1) {
    const out: string[] = [];
    for (const para of rawParagraphs) {
      if (out.length >= maxLines) break;
      const remLines = Math.max(1, maxLines - out.length);
      out.push(...wrapBalancedLines(para, maxCharsPerLine, remLines));
    }
    return out.slice(0, maxLines);
  }
  const words = rawParagraphs[0].split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const joined = words.join(" ");
  if (maxLines <= 1 || joined.length <= maxCharsPerLine || words.length < 2) {
    return [joined];
  }
  if (maxLines === 2) {
    let bestSplit = 1;
    let bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const left = words.slice(0, i).join(" ");
      const right = words.slice(i).join(" ");
      const overflow =
        Math.max(0, left.length - maxCharsPerLine) + Math.max(0, right.length - maxCharsPerLine);
      const imbalance = Math.abs(left.length - right.length);
      const orphanPenalty = i === words.length - 1 && right.length <= 6 ? 25 : 0;
      const numPenalty = /^\d+$/.test(words[i - 1].replace(/[.,;:]+$/, "")) ? 20 : 0;
      const score = overflow * 40 + imbalance + orphanPenalty + numPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestSplit = i;
      }
    }
    return [words.slice(0, bestSplit).join(" "), words.slice(bestSplit).join(" ")];
  }
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cand.length <= maxCharsPerLine || !cur) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  const consumed = lines.reduce((acc, ln) => acc + ln.split(/\s+/).length, 0);
  const rem = words.slice(consumed);
  if (rem.length) lines.push(rem.join(" "));
  else if (cur && lines.length < maxLines) lines.push(cur);
  return lines.slice(0, maxLines);
}

/**
 * Split long Whisper chunks into natural broadcast-readable cues (<= maxChars, 1.2s - 6.0s),
 * preserving numeric-suffix groups (e.g. "661 للهجرة") and avoiding 1-2 word orphans.
 */
export function splitIntoReadableCues(
  rawChunks: Array<{ start: number; end: number; text: string }>,
  maxChars = 76,
): Array<{ start: number; end: number; text: string }> {
  const out: Array<{ start: number; end: number; text: string }> = [];
  for (const chunk of rawChunks) {
    const text = (chunk.text || "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const start = Math.max(0, Number(chunk.start) || 0);
    const end = Math.max(start + 0.5, Number(chunk.end) || start + 2.0);
    if (text.length <= maxChars && end - start <= 6.5) {
      out.push({ start, end, text });
      continue;
    }
    const words = text.split(" ");
    const groups: string[][] = [];
    let cur: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const rem = words.length - i;
      const curStr = cur.join(" ");
      const prevIsNum = cur.length > 0 && /^\d+$/.test(cur[cur.length - 1].replace(/[.,;:]+$/, ""));
      const endsSentence = cur.length >= 4 && /[.!?؟،]$/.test(cur[cur.length - 1]);
      const shouldBreak =
        cur.length >= 4 &&
        !prevIsNum &&
        rem > 2 &&
        (curStr.length + w.length + 1 > maxChars || (endsSentence && curStr.length >= 34));
      if (shouldBreak) {
        groups.push(cur);
        cur = [w];
      } else {
        cur.push(w);
      }
    }
    if (cur.length) groups.push(cur);

    const totalChars = groups.reduce((s, g) => s + g.join(" ").length, 0) || 1;
    let cursor = start;
    const totalDur = end - start;
    for (let idx = 0; idx < groups.length; idx++) {
      const gText = groups[idx].join(" ");
      const share = (gText.length / totalChars) * totalDur;
      const gEnd = idx === groups.length - 1 ? end : Math.round((cursor + Math.max(0.75, share)) * 1000) / 1000;
      out.push({
        start: Math.round(cursor * 1000) / 1000,
        end: Math.min(end, Math.max(cursor + 0.4, gEnd)),
        text: gText,
      });
      cursor = out[out.length - 1].end;
    }
  }
  // Enforce strictly monotonic, non-overlapping timestamps
  for (let i = 1; i < out.length; i++) {
    if (out[i].start < out[i - 1].end) {
      out[i].start = out[i - 1].end;
    }
    if (out[i].end <= out[i].start + 0.25) {
      out[i].end = Math.round((out[i].start + 0.5) * 1000) / 1000;
    }
  }
  return out;
}

function fmtSrtTime(sec: number): string {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function fmtVttTime(sec: number): string {
  return fmtSrtTime(sec).replace(",", ".");
}

function fmtAssTime(sec: number): string {
  const csTotal = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(csTotal / 360000);
  const m = Math.floor((csTotal % 360000) / 6000);
  const s = Math.floor((csTotal % 6000) / 100);
  const cs = csTotal % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function hexToAssColor(hex: string, alpha01 = 1): string {
  const clean = (hex || "#FFFFFF").replace("#", "").padEnd(6, "F");
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  const a = Math.round((1 - Math.max(0, Math.min(1, alpha01))) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `&H${a}${b}${g}${r}`.toUpperCase();
}

function hexToCssRgba(hex: string, opacityPct: number): string {
  const clean = (hex || "#000000").replace("#", "").padEnd(6, "0");
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

export function buildSubtitleFileContent(
  segments: SegmentItem[],
  format: "txt" | "srt" | "vtt" | "ass",
  track: "english" | "original" | "bilingual",
  style?: CaptionStyle,
  sourceLang?: string,
  targetLang?: string,
): string {
  const pickText = (seg: SegmentItem): string => {
    const orig = (seg.original_text || "").trim();
    const eng = (seg.english_text || "").trim();
    const prefix = seg.speaker ? `[${seg.speaker}] ` : "";
    if (track === "original") return `${prefix}${orig}`;
    if (track === "bilingual") {
      return [orig, `${prefix}${eng}`].filter(Boolean).join("\n");
    }
    return `${prefix}${eng || orig}`;
  };

  if (format === "txt") {
    return segments.map((s) => pickText(s)).filter(Boolean).join("\n\n");
  }
  if (format === "srt") {
    return segments
      .map((s, idx) => `${idx + 1}\n${fmtSrtTime(s.start_sec)} --> ${fmtSrtTime(s.end_sec)}\n${pickText(s)}\n`)
      .join("\n");
  }
  if (format === "vtt") {
    const st = normalizeCaptionStyle(style);
    const styleBlock =
      st.bg_enabled && st.bg_opacity > 0
        ? `STYLE\n::cue {\n  color: ${st.text_color || "#FFFFFF"};\n  background-color: ${hexToCssRgba(st.bg_color, st.bg_opacity)};\n}\n\n`
        : "";
    const body = segments
      .map((s) => `${fmtVttTime(s.start_sec)} --> ${fmtVttTime(s.end_sec)}\n${pickText(s)}\n`)
      .join("\n");
    return `WEBVTT\n\n${styleBlock}${body}`;
  }

  // ASS v4+ (preserves background toggle, color, opacity, padding via BorderStyle=3, alignment & per-caption overrides)
  const st = normalizeCaptionStyle(style);
  const sampleTrans = segments.slice(0, 6).map((s) => s.english_text).join(" ");
  const hasBengali = /[\u0980-\u09FF]/.test(sampleTrans) || (targetLang || "").toLowerCase().startsWith("bn");
  const font = hasBengali ? "Noto Sans Bengali" : (st.font_family || "Segoe UI");
  const fSize = st.font_size || 42;
  const boldFlag = st.font_weight === "bold" ? -1 : 0;
  const primaryCol = hexToAssColor(st.text_color || "#FFFFFF", 1);
  const secondaryCol = hexToAssColor(st.secondary_color || "#F3E7C9", 1);
  const useBox = st.bg_enabled && st.bg_opacity > 0;
  const boxCol = hexToAssColor(st.bg_color || "#000000", st.bg_opacity / 100);
  const outlineCol = useBox ? boxCol : hexToAssColor(st.outline_color || "#000000", 1);
  const backCol = useBox ? boxCol : hexToAssColor("#000000", 0.65);
  const borderStyle = useBox ? 3 : 1;
  const assPad = useBox ? Math.max(4, Math.round((st.bg_padding_x + st.bg_padding_y) / 2)) : st.outline_width;
  const assShadow = useBox ? 0 : st.shadow_depth;
  const assAlign = st.alignment === "top" ? 8 : st.alignment === "middle" ? 5 : 2;
  const marginV =
    st.alignment === "top"
      ? Math.max(16, Math.round((st.position_y_pct / 100) * 720))
      : st.alignment === "middle"
        ? 24
        : Math.max(18, Math.round(((100 - st.position_y_pct) / 100) * 720));
  const marginH = Math.max(24, Math.round(((100 - st.max_width_pct) / 200) * 1280));
  const srcRtl = isRtlLang(sourceLang);
  const tgtRtl = isRtlLang(targetLang);

  const lines = [
    "[Script Info]",
    `; Generated by Bayan Studio v${BAYAN_VERSION} (Independent Caption Background & Bangla Unicode Support)`,
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 720",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Primary,${font},${fSize},${primaryCol},&H0015CCFA,${outlineCol},${backCol},${boldFlag},0,0,0,100,100,0,0,${borderStyle},${assPad},${assShadow},${assAlign},${marginH},${marginH},${marginV},1`,
    `Style: Secondary,${srcRtl ? "Tahoma" : font},${Math.round(fSize * 0.86)},${secondaryCol},&H0015CCFA,${outlineCol},${backCol},${boldFlag},0,0,0,100,100,0,0,${borderStyle},${assPad},${assShadow},${assAlign},${marginH},${marginH},${marginV + Math.round(fSize * 2.2)},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  const buildSegBgTag = (seg: SegmentItem): string => {
    if (!seg.bg_override) return "";
    const eff = resolveEffectiveCaptionBg(st, seg);
    if (!eff.bg_enabled || eff.bg_opacity <= 0) {
      return `{\\3a&HFF&\\4a&HFF&\\bord${st.outline_width}}`;
    }
    const hex = (eff.bg_color || "#000000").replace("#", "").padEnd(6, "0");
    const bgr = `${hex.slice(4, 6)}${hex.slice(2, 4)}${hex.slice(0, 2)}`.toUpperCase();
    const alpha = Math.round((1 - Math.max(0, Math.min(1, eff.bg_opacity / 100))) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
    const pad = Math.max(4, Math.round((eff.bg_padding_x + eff.bg_padding_y) / 2));
    return `{\\3c&H${bgr}&\\4c&H${bgr}&\\3a&H${alpha}&\\4a&H${alpha}&\\bord${pad}}`;
  };

  for (const s of segments) {
    const start = fmtAssTime(s.start_sec);
    const end = fmtAssTime(s.end_sec);
    const orig = (s.original_text || "").trim();
    const eng = (s.english_text || "").trim();
    const ov = buildSegBgTag(s);
    if (track === "original") {
      const wrapped = wrapBalancedLines(orig, 46, st.max_lines).join("\\N");
      lines.push(`Dialogue: 1,${start},${end},Primary,,0,0,0,,${ov}${srcRtl ? `\u202B${wrapped}\u202C` : wrapped}`);
    } else if (track === "bilingual") {
      if (orig) {
        const wOrig = wrapBalancedLines(orig, 48, st.max_lines).join("\\N");
        lines.push(`Dialogue: 0,${start},${end},Secondary,,0,0,0,,${ov}${srcRtl ? `\u202B${wOrig}\u202C` : wOrig}`);
      }
      if (eng) {
        const wEng = wrapBalancedLines(eng, 46, st.max_lines).join("\\N");
        lines.push(`Dialogue: 1,${start},${end},Primary,,0,0,0,,${ov}${tgtRtl ? `\u202B${wEng}\u202C` : wEng}`);
      }
    } else {
      const wEng = wrapBalancedLines(eng || orig, 46, st.max_lines).join("\\N");
      lines.push(`Dialogue: 1,${start},${end},Primary,,0,0,0,,${ov}${tgtRtl ? `\u202B${wEng}\u202C` : wEng}`);
    }
  }
  return "\uFEFF" + lines.join("\n") + "\n";
}
