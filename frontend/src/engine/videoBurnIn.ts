import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { CaptionStyle, SegmentItem } from "../types";
import { isRtlLang, normalizeCaptionStyle, resolveEffectiveCaptionBg } from "./stylePresets";
import { projectWordTimings, wrapBalancedLines } from "./subtitleSync";

export interface BurnInOptions {
  mediaBlob: Blob;
  mediaKind: "video" | "audio";
  segments: SegmentItem[];
  style: CaptionStyle;
  sourceLanguage: string;
  targetLanguage: string;
  resolution: "original" | "1080p" | "720p";
  includeSpeakers: boolean;
  burnIn: boolean;
  onProgress: (pct: number, stage: string, phase?: "preparing" | "rendering" | "encoding" | "muxing" | "finalizing") => void;
  isCancelled: () => boolean;
}

export interface BurnInResult {
  blob: Blob;
  encoderUsed: string;
  mimeType: string;
  extension: string;
  durationSec: number;
  width: number;
  height: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const c = (hex || "#000000").replace("#", "").padEnd(6, "0");
  const r = parseInt(c.slice(0, 2), 16) || 0;
  const g = parseInt(c.slice(2, 4), 16) || 0;
  const b = parseInt(c.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function evenDim(n: number): number {
  const v = Math.max(2, Math.round(n));
  return v % 2 === 0 ? v : v - 1;
}

function computeTargetDimensions(
  srcW: number,
  srcH: number,
  resolution: "original" | "1080p" | "720p",
): { width: number; height: number } {
  const baseW = srcW > 0 ? srcW : 1280;
  const baseH = srcH > 0 ? srcH : 720;
  if (resolution === "original") {
    return { width: evenDim(baseW), height: evenDim(baseH) };
  }
  const maxLong = resolution === "1080p" ? 1920 : 1280;
  const maxShort = resolution === "1080p" ? 1080 : 720;
  const isPortrait = baseH > baseW;
  const targetW = isPortrait ? maxShort : maxLong;
  const targetH = isPortrait ? maxLong : maxShort;
  const scale = Math.min(1, targetW / baseW, targetH / baseH);
  return { width: evenDim(baseW * scale), height: evenDim(baseH * scale) };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws active captions directly onto a 2D canvas frame using native OS/browser HarfBuzz shaping
 * (connected Arabic/Urdu cursive RTL, bidirectional numerals, balanced 2-line wrap, stacked
 * non-overlapping Bilingual rows, and golden active-word TikTok Karaoke pop).
 */
export function renderCaptionsOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tSec: number,
  segments: SegmentItem[],
  style: CaptionStyle,
  sourceLang: string,
  targetLang: string,
  includeSpeakers: boolean,
): void {
  const seg = segments.find((s) => tSec >= s.start_sec && tSec <= s.end_sec);
  if (!seg) return;

  const normStyle = normalizeCaptionStyle(style);
  const bg = resolveEffectiveCaptionBg(normStyle, seg);

  const scale = Math.min(width, height) / 720;
  const primaryFontPx = Math.max(16, Math.round(normStyle.font_size * scale));
  const secondaryFontPx = Math.max(14, Math.round(normStyle.font_size * 0.86 * scale));
  const weight = normStyle.font_weight === "bold" ? "700" : "400";
  const fontFallback = '"Noto Sans Bengali", "Nirmala UI", "Segoe UI", "Tahoma", "Noto Naskh Arabic", Arial, sans-serif';

  const prefix = includeSpeakers && seg.speaker ? `[${seg.speaker}] ` : "";
  const orig = (seg.original_text || "").trim();
  const trans = (seg.english_text || "").trim();

  const primaryText = normStyle.caption_mode === "original" ? orig : trans || orig;
  const primaryHasBn = /[\u0980-\u09FF]/.test(primaryText);
  const secondaryHasBn = /[\u0980-\u09FF]/.test(orig);
  const primaryFont = primaryHasBn
    ? `${weight} ${primaryFontPx}px "Noto Sans Bengali", "${normStyle.font_family}", "Nirmala UI", ${fontFallback}`
    : `${weight} ${primaryFontPx}px "${normStyle.font_family}", ${fontFallback}`;
  const secondaryFont = secondaryHasBn
    ? `${weight} ${secondaryFontPx}px "Noto Sans Bengali", "${normStyle.font_family}", "Nirmala UI", ${fontFallback}`
    : `${weight} ${secondaryFontPx}px "${isRtlLang(sourceLang) ? "Tahoma" : normStyle.font_family}", ${fontFallback}`;

  const primaryRtl = normStyle.caption_mode === "original" ? isRtlLang(sourceLang) : isRtlLang(targetLang);
  const showSecondary = normStyle.caption_mode === "bilingual" && Boolean(orig) && Boolean(trans);
  const secondaryRtl = isRtlLang(sourceLang);

  const usableW = Math.round(width * (Math.max(40, Math.min(94, normStyle.max_width_pct)) / 100));
  const maxCharsPrimary = Math.max(16, Math.min(60, Math.floor(usableW / Math.max(9, primaryFontPx * (primaryHasBn ? 0.58 : 0.54)))));
  const maxCharsSecondary = Math.max(18, Math.min(64, Math.floor(usableW / Math.max(9, secondaryFontPx * (secondaryHasBn ? 0.56 : 0.52)))));

  const primaryLines = wrapBalancedLines(`${prefix}${primaryText}`, maxCharsPrimary, normStyle.max_lines);
  const secondaryLines = showSecondary ? wrapBalancedLines(orig, maxCharsSecondary, normStyle.max_lines) : [];

  // Fade / pop animation envelope
  let alpha = 1;
  let animScale = 1;
  const elapsed = tSec - seg.start_sec;
  const remaining = seg.end_sec - tSec;
  if (normStyle.animation === "fade") {
    alpha = Math.min(1, elapsed / 0.12, remaining / 0.1);
  } else if (normStyle.animation === "pop" && elapsed < 0.12) {
    animScale = 0.92 + 0.08 * (elapsed / 0.12);
    alpha = Math.min(1, elapsed / 0.08);
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lineHPrimary = primaryFontPx * Math.max(1.1, normStyle.line_spacing || 1.24);
  const lineHSecondary = secondaryFontPx * Math.max(1.1, normStyle.line_spacing || 1.24);
  const showBg = bg.bg_enabled && bg.bg_opacity > 0;
  const padX = Math.max(2, Math.round(bg.bg_padding_x * scale));
  const padY = Math.max(2, Math.round(bg.bg_padding_y * scale));
  const radiusPx = Math.max(0, Math.round(bg.bg_border_radius * scale));

  const primaryBlockH = primaryLines.length * lineHPrimary + (showBg ? padY * 2 : 0);
  const secondaryBlockH = secondaryLines.length > 0 ? secondaryLines.length * lineHSecondary + (showBg ? padY * 2 : 0) : 0;
  const gapBetweenBlocks = secondaryLines.length > 0 ? Math.round(12 * scale) : 0;
  const totalBlockH = primaryBlockH + secondaryBlockH + gapBetweenBlocks;

  // Vertical anchor from alignment + position_y_pct (mirrors live DOM preview & Android Media3)
  let bottomY: number;
  if (normStyle.alignment === "top") {
    const topY = Math.max(12 * scale, (normStyle.position_y_pct / 100) * height);
    bottomY = topY + totalBlockH;
  } else if (normStyle.alignment === "middle") {
    const midY = (normStyle.position_y_pct / 100) * height;
    bottomY = midY + totalBlockH / 2;
  } else {
    bottomY = Math.min(height - 12 * scale, (normStyle.position_y_pct / 100) * height);
  }

  const drawTextBlock = (
    lines: string[],
    fontSpec: string,
    _fontPx: number,
    lineH: number,
    textColor: string,
    blockBottomY: number,
    isRtl: boolean,
    enableKaraoke: boolean,
  ) => {
    if (!lines.length) return;
    ctx.save();
    ctx.font = fontSpec;
    ctx.direction = isRtl ? "rtl" : "ltr";

    const lineWidths = lines.map((ln) => ctx.measureText(ln).width);
    const maxLineW = Math.min(usableW, Math.max(...lineWidths, 36));
    const effPadY = showBg ? padY : 0;
    const blockH = lines.length * lineH + effPadY * 2;
    const blockTopY = blockBottomY - blockH;
    const centerX = width / 2;

    if (animScale !== 1) {
      ctx.translate(centerX, blockTopY + blockH / 2);
      ctx.scale(animScale, animScale);
      ctx.translate(-centerX, -(blockTopY + blockH / 2));
    }

    // Independent tight-wrapping Caption Background panel (follows caption position & bounds exactly)
    if (showBg) {
      const boxW = Math.min(width - Math.round(16 * scale), maxLineW + padX * 2);
      ctx.fillStyle = hexToRgba(bg.bg_color, bg.bg_opacity / 100);
      drawRoundedRect(
        ctx,
        centerX - boxW / 2,
        blockTopY,
        boxW,
        blockH,
        radiusPx,
      );
    }

    // Word timings for active-word karaoke highlight (LTR translated/primary track)
    const wantKaraoke = enableKaraoke && !isRtl;
    const wordTimings = wantKaraoke
      ? projectWordTimings(seg.start_sec, seg.end_sec, lines.join(" "))
      : [];
    let activeWordIdx = -1;
    if (wantKaraoke && wordTimings.length) {
      activeWordIdx = wordTimings.findIndex((w) => tSec >= w.start && tSec <= w.end);
      if (activeWordIdx < 0) {
        for (let k = wordTimings.length - 1; k >= 0; k--) {
          if (tSec >= wordTimings[k].start) {
            activeWordIdx = k;
            break;
          }
        }
      }
    }

    const outlinePx = Math.max(0, normStyle.outline_width * scale * 2);
    const shadowPx = Math.max(0, normStyle.shadow_depth * scale * 1.4);

    let globalWordCursor = 0;
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      const y = blockTopY + effPadY + li * lineH + lineH / 2;

      if (wantKaraoke && wordTimings.length) {
        const lineWords = ln.split(" ");
        const spaceW = ctx.measureText(" ").width;
        const wordWidths = lineWords.map((w) => ctx.measureText(w).width);
        const totalLineW = wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, lineWords.length - 1);
        let xCursor = centerX - totalLineW / 2;

        for (let wi = 0; wi < lineWords.length; wi++) {
          const wText = lineWords[wi];
          const wWidth = wordWidths[wi];
          const isActive = globalWordCursor === activeWordIdx;
          const wordCenterX = xCursor + wWidth / 2;

          ctx.save();
          if (isActive && normStyle.animation === "karaoke") {
            ctx.translate(wordCenterX, y);
            ctx.scale(1.08, 1.08);
            ctx.translate(-wordCenterX, -y);
          }
          if (shadowPx > 0) {
            ctx.shadowColor = "rgba(0,0,0,0.85)";
            ctx.shadowBlur = shadowPx * 2;
            ctx.shadowOffsetY = shadowPx;
          }
          if (outlinePx > 0.2) {
            ctx.lineJoin = "round";
            ctx.miterLimit = 2;
            ctx.lineWidth = outlinePx;
            ctx.strokeStyle = normStyle.outline_color || "#000000";
            ctx.strokeText(wText, wordCenterX, y);
          }
          ctx.fillStyle = isActive ? normStyle.highlight_color || "#FACC15" : textColor;
          ctx.fillText(wText, wordCenterX, y);
          ctx.restore();

          xCursor += wWidth + spaceW;
          globalWordCursor++;
        }
      } else {
        if (shadowPx > 0) {
          ctx.shadowColor = "rgba(0,0,0,0.82)";
          ctx.shadowBlur = shadowPx * 1.8;
          ctx.shadowOffsetY = shadowPx;
        }
        if (outlinePx > 0.2) {
          ctx.lineJoin = "round";
          ctx.miterLimit = 2;
          ctx.lineWidth = outlinePx;
          ctx.strokeStyle = normStyle.outline_color || "#000000";
          ctx.strokeText(ln, centerX, y);
        }
        ctx.fillStyle = textColor;
        ctx.fillText(ln, centerX, y);
      }
    }
    ctx.restore();
  };

  // Draw primary track at bottom, secondary (original Arabic/Urdu) cleanly stacked above
  drawTextBlock(
    primaryLines,
    primaryFont,
    primaryFontPx,
    lineHPrimary,
    normStyle.text_color || "#FFFFFF",
    bottomY,
    primaryRtl,
    normStyle.active_word_highlight || normStyle.animation === "karaoke",
  );
  if (secondaryLines.length) {
    drawTextBlock(
      secondaryLines,
      secondaryFont,
      secondaryFontPx,
      lineHSecondary,
      normStyle.secondary_color || "#F3E7C9",
      bottomY - primaryBlockH - gapBetweenBlocks,
      secondaryRtl,
      false,
    );
  }
  ctx.restore();
}

function drawAudioStudioBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tSec: number,
  duration: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#0B1120");
  grad.addColorStop(0.55, "#111B30");
  grad.addColorStop(1, "#090D16");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle gold brand header & progress bar
  ctx.fillStyle = "rgba(212, 175, 55, 0.22)";
  ctx.fillRect(0, 0, width, 4);
  const pct = duration > 0 ? Math.min(1, Math.max(0, tSec / duration)) : 0;
  ctx.fillStyle = "#D4AF37";
  ctx.fillRect(0, 0, width * pct, 4);

  ctx.save();
  ctx.fillStyle = "rgba(243, 231, 201, 0.72)";
  ctx.font = `600 ${Math.round(height * 0.032)}px "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("BAYAN STUDIO", width / 2, height * 0.16);
  ctx.restore();
}

async function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.002 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error("Video seek failed during client-side render"));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 1500);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onErr);
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onErr, { once: true });
    video.currentTime = Math.min(Math.max(0, timeSec), Math.max(0, (video.duration || timeSec) - 0.01));
  });
}

async function decodeAudioSafe(blob: Blob): Promise<AudioBuffer | null> {
  try {
    // Pass ArrayBuffer directly without .slice(0) to avoid doubling video RAM footprint
    const buf = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(buf);
      return decoded;
    } finally {
      await ctx.close();
    }
  } catch {
    return null;
  }
}

async function probeSupportedH264Config(width: number, height: number, fps: number, bitrate: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const codecs = ["avc1.640028", "avc1.4d002a", "avc1.42001f", "avc1.42E01E"];
  const accels: HardwareAcceleration[] = ["prefer-hardware", "no-preference"];
  for (const hardwareAcceleration of accels) {
    for (const codec of codecs) {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: "avc" },
      };
      try {
        const sup = await VideoEncoder.isConfigSupported(cfg);
        if (sup.supported) return cfg;
      } catch {
        /* try next codec profile */
      }
    }
  }
  return null;
}

export async function renderBurnedInVideoClientSide(opts: BurnInOptions): Promise<BurnInResult> {
  opts.onProgress(3, "Preparing source media for on-device export…", "preparing");

  const mediaUrl = URL.createObjectURL(opts.mediaBlob);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = mediaUrl;
  video.load();

  let duration = 0;
  let srcW = 1280;
  let srcH = 720;
  let canvas: HTMLCanvasElement | null = null;

  try {
    if (opts.mediaKind === "video") {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(loadTimer);
          resolve();
        };
        const fail = (msg: string) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(loadTimer);
          reject(new Error(msg));
        };
        const loadTimer = window.setTimeout(() => {
          if (video.readyState >= 1 && video.videoWidth > 0) done();
          else fail("Timed out loading source video for local MP4 export. Re-select the source file or lower export resolution.");
        }, 15_000);
        video.onloadeddata = done;
        video.oncanplay = done;
        video.onerror = () => fail("Browser could not decode source video codec for export.");
      });
      duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      srcW = video.videoWidth || 1280;
      srcH = video.videoHeight || 720;
    }

    const audioBuffer = await decodeAudioSafe(opts.mediaBlob);
    if (duration <= 0 && audioBuffer) {
      duration = audioBuffer.duration;
    }
    if (duration <= 0) {
      const lastEnd = opts.segments.reduce((m, s) => Math.max(m, s.end_sec), 5);
      duration = lastEnd;
    }

    const { width, height } = computeTargetDimensions(srcW, srcH, opts.resolution);
    const fps = 24;
    const bitrate = width >= 1920 ? 4_500_000 : width >= 1280 ? 2_400_000 : 1_500_000;

    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas context unavailable");

    // Primary path: Hardware-accelerated WebCodecs H.264 + AAC -> portable .mp4 via mp4-muxer
    const videoConfig = await probeSupportedH264Config(width, height, fps, bitrate);
    if (videoConfig && typeof VideoFrame !== "undefined") {
      opts.onProgress(8, `Initializing H.264 encoder (${width}×${height})…`, "encoding");

      let audioConfig: AudioEncoderConfig | null = null;
      if (audioBuffer && typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined") {
        const candidateAudio: AudioEncoderConfig = {
          codec: "mp4a.40.2",
          numberOfChannels: Math.min(2, audioBuffer.numberOfChannels),
          sampleRate: audioBuffer.sampleRate,
          bitrate: 128_000,
        };
        try {
          const sup = await AudioEncoder.isConfigSupported(candidateAudio);
          if (sup.supported) audioConfig = candidateAudio;
        } catch {
          audioConfig = null;
        }
      }

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
        video: {
          codec: "avc",
          width,
          height,
        },
        ...(audioConfig
          ? {
              audio: {
                codec: "aac",
                numberOfChannels: audioConfig.numberOfChannels,
                sampleRate: audioConfig.sampleRate,
              },
            }
          : {}),
      });

      let encodeError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      videoEncoder.configure(videoConfig);

      let audioEncoder: AudioEncoder | null = null;
      if (audioConfig && audioBuffer) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => {
            encodeError = err instanceof Error ? err : new Error(String(err));
          },
        });
        audioEncoder.configure(audioConfig);
      }

      const totalFrames = Math.max(1, Math.ceil(duration * fps));
      const frameDurationUs = Math.round(1_000_000 / fps);

      for (let i = 0; i < totalFrames; i++) {
        if (opts.isCancelled()) {
          videoEncoder.close();
          audioEncoder?.close();
          throw new Error("Export cancelled by user");
        }
        if (encodeError) throw encodeError;

        const t = Math.min(duration, i / fps);
        if (opts.mediaKind === "video") {
          await seekVideo(video, t);
          ctx.drawImage(video, 0, 0, width, height);
        } else {
          drawAudioStudioBackground(ctx, width, height, t, duration);
        }

        if (opts.burnIn) {
          renderCaptionsOnCanvas(
            ctx,
            width,
            height,
            t,
            opts.segments,
            opts.style,
            opts.sourceLanguage,
            opts.targetLanguage,
            opts.includeSpeakers,
          );
        }

        const frame = new VideoFrame(canvas, {
          timestamp: i * frameDurationUs,
          duration: frameDurationUs,
        });
        videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();

        // Backpressure guard & periodic main-thread yield so UI + Cancel remain fluid
        if (videoEncoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
        } else if (i % 4 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }

        if (i % 6 === 0 || i === totalFrames - 1) {
          const pct = Math.min(84, 10 + Math.round((i / totalFrames) * 74));
          opts.onProgress(pct, `Rendering captions & encoding frames (${i + 1}/${totalFrames})…`, "rendering");
        }
      }

      opts.onProgress(86, "Encoding AAC audio track…", "encoding");
      await videoEncoder.flush();
      videoEncoder.close();

      if (audioEncoder && audioBuffer && audioConfig) {
        const chCount = audioConfig.numberOfChannels;
        const sr = audioBuffer.sampleRate;
        const chunkFrames = 1024;
        const totalSamples = audioBuffer.length;
        for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
          if (opts.isCancelled()) {
            audioEncoder.close();
            throw new Error("Export cancelled by user");
          }
          const count = Math.min(chunkFrames, totalSamples - offset);
          const planar = new Float32Array(count * chCount);
          for (let c = 0; c < chCount; c++) {
            const chData = audioBuffer.getChannelData(c);
            planar.set(chData.subarray(offset, offset + count), c * count);
          }
          const audioData = new AudioData({
            format: "f32-planar",
            sampleRate: sr,
            numberOfFrames: count,
            numberOfChannels: chCount,
            timestamp: Math.round((offset / sr) * 1_000_000),
            data: planar,
          });
          audioEncoder.encode(audioData);
          audioData.close();
          if ((offset / chunkFrames) % 64 === 0) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        await audioEncoder.flush();
        audioEncoder.close();
      }

      if (encodeError) throw encodeError;
      opts.onProgress(94, "Muxing H.264 + AAC into portable MP4 container…", "muxing");
      muxer.finalize();
      opts.onProgress(98, "Finalizing MP4 file…", "finalizing");
      const mp4Blob = new Blob([target.buffer], { type: "video/mp4" });
      if (mp4Blob.size < 256) {
        throw new Error("MP4 muxing produced an empty file. Please retry with 720p resolution.");
      }
      opts.onProgress(100, "MP4 export ready for download!", "finalizing");
      return {
        blob: mp4Blob,
        encoderUsed: `webcodecs_${videoConfig.codec}${audioConfig ? "+aac" : ""}`,
        mimeType: "video/mp4",
        extension: ".mp4",
        durationSec: duration,
        width,
        height,
      };
    }

    // Fallback path: MediaRecorder real-time capture (older Firefox / legacy WebView)
    opts.onProgress(12, "WebCodecs unavailable — using real-time MediaRecorder fallback…");
    const mimeCandidates = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const pickedMime = mimeCandidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) || "video/webm";
    const ext = pickedMime.includes("mp4") ? ".mp4" : ".webm";

    const stream = canvas.captureStream(fps);
    let recAudioCtx: AudioContext | null = null;
    if (opts.mediaKind === "video") {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        recAudioCtx = new AudioCtx();
        const srcNode = recAudioCtx.createMediaElementSource(video);
        const dest = recAudioCtx.createMediaStreamDestination();
        srcNode.connect(dest);
        dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        video.muted = false;
      } catch {
        video.muted = true;
      }
    }

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: pickedMime, videoBitsPerSecond: bitrate });
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: pickedMime }));
      recorder.onerror = () => reject(new Error("MediaRecorder fallback failed"));
    });

    recorder.start(250);
    video.currentTime = 0;
    await video.play();

    await new Promise<void>((resolve, reject) => {
      const drawLoop = () => {
        if (opts.isCancelled()) {
          video.pause();
          recorder.stop();
          reject(new Error("Export cancelled by user"));
          return;
        }
        const t = video.currentTime;
        ctx.drawImage(video, 0, 0, width, height);
        if (opts.burnIn) {
          renderCaptionsOnCanvas(
            ctx,
            width,
            height,
            t,
            opts.segments,
            opts.style,
            opts.sourceLanguage,
            opts.targetLanguage,
            opts.includeSpeakers,
          );
        }
        opts.onProgress(Math.min(95, 15 + Math.round((t / Math.max(0.1, duration)) * 80)), `Recording subtitled video (${t.toFixed(1)}s / ${duration.toFixed(1)}s)…`);
        if (video.ended || t >= duration - 0.04) {
          recorder.stop();
          resolve();
          return;
        }
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);
    });

    const outBlob = await donePromise;
    await recAudioCtx?.close();
    opts.onProgress(100, "Export ready!");
    return {
      blob: outBlob,
      encoderUsed: `mediarecorder_${ext.slice(1)}`,
      mimeType: pickedMime,
      extension: ext,
      durationSec: duration,
      width,
      height,
    };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    URL.revokeObjectURL(mediaUrl);
  }
}
