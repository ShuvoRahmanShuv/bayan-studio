package com.bayanstudio.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.text.style.BackgroundColorSpan;
import android.text.style.ForegroundColorSpan;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Hardware-composited OpenGL ES subtitle overlay for AndroidX Media3 Transformer.
 *
 * Uses Android's built-in HarfBuzz + ICU BiDi StaticLayout engine for exact Arabic/Urdu/Persian/Bengali
 * cursive shaping and caches a single reusable ARGB_8888 Bitmap so 4 GB RAM phones suffer zero per-frame
 * bitmap GC churn during 720p/1080p MP4 export.
 */
@OptIn(markerClass = UnstableApi.class)
public final class BayanSubtitleOverlay extends BitmapOverlay {

    static final class WordCue {
        final String word;
        final long startUs;
        final long endUs;

        WordCue(String word, long startUs, long endUs) {
            this.word = word;
            this.startUs = startUs;
            this.endUs = endUs;
        }
    }

    static final class BgOverride {
        final boolean enabled;
        final int color;
        final float opacity;
        final float paddingX;
        final float paddingY;
        final float borderRadius;

        BgOverride(boolean enabled, int color, float opacity, float paddingX, float paddingY, float borderRadius) {
            this.enabled = enabled;
            this.color = color;
            this.opacity = opacity;
            this.paddingX = paddingX;
            this.paddingY = paddingY;
            this.borderRadius = borderRadius;
        }
    }

    static final class SubtitleCue {
        final long startUs;
        final long endUs;
        final String speaker;
        final String originalText;
        final String englishText;
        final List<WordCue> words;
        final BgOverride bgOverride;

        SubtitleCue(
                long startUs,
                long endUs,
                String speaker,
                String originalText,
                String englishText,
                List<WordCue> words,
                BgOverride bgOverride
        ) {
            this.startUs = startUs;
            this.endUs = endUs;
            this.speaker = speaker;
            this.originalText = originalText;
            this.englishText = englishText;
            this.words = words;
            this.bgOverride = bgOverride;
        }
    }

    private final int width;
    private final int height;
    private final List<SubtitleCue> cues;
    private final String captionMode;
    private final float fontSize;
    private final boolean bold;
    private final int textColor;
    private final boolean textGradientEnabled;
    private final int textGradientStart;
    private final int textGradientEnd;
    private final int highlightColor;
    private final int wordPillColor;
    private final int secondaryColor;
    private final boolean bgEnabled;
    private final int bgColor;
    private final float bgOpacity;
    private final float bgPaddingX;
    private final float bgPaddingY;
    private final float bgBorderRadius;
    private final int outlineColor;
    private final float outlineWidth;
    private final float shadowDepth;
    private final String alignment;
    private final float positionYPct;
    private final float safeAreaPct;
    private final float letterSpacingPx;
    private final String textTransform;
    private final float maxWidthPct;
    private final int maxLines;
    private final String animation;
    private final boolean activeWordHighlight;
    private final boolean includeSpeakers;
    private final boolean sourceRtl;
    private final boolean targetRtl;

    private Bitmap cachedBitmap;
    private Canvas cachedCanvas;
    private String lastRenderedKey = null;

    public BayanSubtitleOverlay(
            int width,
            int height,
            String segmentsJson,
            String styleJson,
            String sourceLang,
            String targetLang,
            boolean includeSpeakers
    ) {
        this.width = Math.max(2, width);
        this.height = Math.max(2, height);
        this.includeSpeakers = includeSpeakers;
        this.sourceRtl = isRtl(sourceLang);
        this.targetRtl = isRtl(targetLang);
        this.cues = parseSegments(segmentsJson);

        JSONObject st;
        try {
            st = new JSONObject(styleJson != null ? styleJson : "{}");
        } catch (Exception e) {
            st = new JSONObject();
        }
        this.captionMode = st.optString("caption_mode", "translated");
        this.fontSize = (float) st.optDouble("font_size", 32.0);
        String fw = st.optString("font_weight", "bold").trim().toLowerCase();
        this.bold = "bold".equals(fw) || "700".equals(fw) || "800".equals(fw) || "600".equals(fw);
        this.textColor = parseColorSafe(st.optString("text_color", "#FFFFFF"), Color.WHITE);
        this.textGradientEnabled = st.optBoolean("text_gradient_enabled", false);
        this.textGradientStart = parseColorSafe(st.optString("text_gradient_start", "#FFFFFF"), Color.WHITE);
        this.textGradientEnd = parseColorSafe(st.optString("text_gradient_end", "#FDE68A"), Color.rgb(253, 230, 138));
        this.highlightColor = parseColorSafe(st.optString("highlight_color", "#FACC15"), Color.rgb(250, 204, 21));
        String wp = st.optString("word_pill_color", "").trim();
        this.wordPillColor = wp.isEmpty() ? 0 : parseColorSafe(wp, 0);
        this.secondaryColor = parseColorSafe(st.optString("secondary_color", "#F3E7C9"), Color.rgb(243, 231, 201));
        this.bgColor = parseColorSafe(st.optString("bg_color", "#000000"), Color.BLACK);
        float rawOp = (float) st.optDouble("bg_opacity", 60.0);
        this.bgOpacity = normalizeOpacity(rawOp);
        this.bgEnabled = st.has("bg_enabled") ? st.optBoolean("bg_enabled", true) : (this.bgOpacity > 0.01f);
        this.bgPaddingX = clampFloat((float) st.optDouble("bg_padding_x", 14.0), 2f, 48f);
        this.bgPaddingY = clampFloat((float) st.optDouble("bg_padding_y", 7.0), 2f, 32f);
        this.bgBorderRadius = clampFloat((float) st.optDouble("bg_border_radius", 8.0), 0f, 32f);
        this.outlineColor = parseColorSafe(st.optString("outline_color", "#000000"), Color.BLACK);
        this.outlineWidth = (float) st.optDouble("outline_width", 2.0);
        this.shadowDepth = (float) st.optDouble("shadow_depth", 2.0);
        this.alignment = st.optString("alignment", "bottom");
        this.positionYPct = (float) st.optDouble("position_y_pct", 86.0);
        this.safeAreaPct = clampFloat((float) st.optDouble("safe_area_pct", 6.0), 0f, 18f);
        this.letterSpacingPx = clampFloat((float) st.optDouble("letter_spacing", 0.0), 0f, 4f);
        this.textTransform = st.optString("text_transform", "none");
        this.maxWidthPct = (float) st.optDouble("max_width_pct", 88.0);
        this.maxLines = Math.max(1, Math.min(4, st.optInt("max_lines", 2)));
        String anim = st.optString("animation", "none");
        this.animation = anim != null ? anim.trim().toLowerCase() : "none";
        this.activeWordHighlight = st.optBoolean("active_word_highlight", false) || "karaoke".equalsIgnoreCase(this.animation);

        this.cachedBitmap = Bitmap.createBitmap(this.width, this.height, Bitmap.Config.ARGB_8888);
        this.cachedCanvas = new Canvas(this.cachedBitmap);
    }

    private static boolean isRtl(String lang) {
        if (lang == null) return false;
        String l = lang.toLowerCase();
        return l.startsWith("ar") || l.startsWith("ur") || l.startsWith("fa") || l.startsWith("he");
    }

    private static int parseColorSafe(String hex, int fallback) {
        try {
            if (hex == null || hex.trim().isEmpty()) return fallback;
            String clean = hex.trim();
            if (!clean.startsWith("#")) clean = "#" + clean;
            return Color.parseColor(clean);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static float normalizeOpacity(float rawOp) {
        if (Float.isNaN(rawOp) || Float.isInfinite(rawOp)) return 0.6f;
        return rawOp > 1.0f ? Math.max(0f, Math.min(1f, rawOp / 100f)) : Math.max(0f, Math.min(1f, rawOp));
    }

    private static float clampFloat(float v, float lo, float hi) {
        if (Float.isNaN(v) || Float.isInfinite(v)) return lo;
        return Math.max(lo, Math.min(hi, v));
    }

    private static List<SubtitleCue> parseSegments(String json) {
        List<SubtitleCue> list = new ArrayList<>();
        if (json == null || json.isEmpty()) return list;
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                long sUs = Math.round(o.optDouble("start_sec", 0.0) * 1_000_000.0);
                long eUs = Math.round(o.optDouble("end_sec", 0.0) * 1_000_000.0);
                String spk = o.isNull("speaker") ? null : o.optString("speaker", null);
                String orig = o.optString("original_text", "").trim();
                String eng = o.optString("english_text", "").trim();
                List<WordCue> wList = new ArrayList<>();
                JSONArray wArr = o.optJSONArray("words");
                if (wArr != null) {
                    for (int j = 0; j < wArr.length(); j++) {
                        JSONObject wo = wArr.optJSONObject(j);
                        if (wo == null) continue;
                        String wt = wo.optString("word", "").trim();
                        if (!wt.isEmpty()) {
                            wList.add(new WordCue(
                                    wt,
                                    Math.round(wo.optDouble("start", 0.0) * 1_000_000.0),
                                    Math.round(wo.optDouble("end", 0.0) * 1_000_000.0)
                            ));
                        }
                    }
                }
                BgOverride bgOv = null;
                JSONObject bgObj = o.optJSONObject("bg_override");
                if (bgObj != null) {
                    float ovOp = normalizeOpacity((float) bgObj.optDouble("bg_opacity", 60.0));
                    boolean ovEn = bgObj.has("bg_enabled") ? bgObj.optBoolean("bg_enabled", true) : (ovOp > 0.01f);
                    int ovCol = parseColorSafe(bgObj.optString("bg_color", "#000000"), Color.BLACK);
                    float ovPx = clampFloat((float) bgObj.optDouble("bg_padding_x", 14.0), 2f, 48f);
                    float ovPy = clampFloat((float) bgObj.optDouble("bg_padding_y", 7.0), 2f, 32f);
                    float ovRad = clampFloat((float) bgObj.optDouble("bg_border_radius", 8.0), 0f, 32f);
                    bgOv = new BgOverride(ovEn, ovCol, ovOp, ovPx, ovPy, ovRad);
                }
                list.add(new SubtitleCue(sUs, Math.max(sUs + 100_000L, eUs), spk, orig, eng, wList, bgOv));
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    @NonNull
    @Override
    public Bitmap getBitmap(long presentationTimeUs) {
        int activeIdx = -1;
        for (int i = 0; i < cues.size(); i++) {
            SubtitleCue c = cues.get(i);
            if (presentationTimeUs >= c.startUs && presentationTimeUs <= c.endUs) {
                activeIdx = i;
                break;
            }
        }

        if (activeIdx < 0) {
            if (!"EMPTY".equals(lastRenderedKey)) {
                cachedCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR);
                lastRenderedKey = "EMPTY";
            }
            return cachedBitmap;
        }

        SubtitleCue cue = cues.get(activeIdx);
        String prefix = (includeSpeakers && cue.speaker != null && !cue.speaker.isEmpty()) ? "[" + cue.speaker + "] " : "";
        String primaryText = "original".equals(captionMode)
                ? cue.originalText
                : (!cue.englishText.isEmpty() ? cue.englishText : cue.originalText);
        boolean primaryRtl = "original".equals(captionMode) ? sourceRtl : targetRtl;
        boolean showSecondary = "bilingual".equals(captionMode) && !cue.originalText.isEmpty() && !cue.englishText.isEmpty();

        String rawPrimary = (prefix + primaryText).trim();
        String fullPrimary = applyTextTransform(rawPrimary, primaryRtl);
        int activeWordIdx = -1;
        if (activeWordHighlight && !primaryRtl && !fullPrimary.isEmpty()) {
            String[] words = fullPrimary.split("\\s+");
            if (words.length > 0) {
                long dur = Math.max(1L, cue.endUs - cue.startUs);
                float frac = Math.max(0f, Math.min(0.999f, (float) (presentationTimeUs - cue.startUs) / (float) dur));
                activeWordIdx = Math.min(words.length - 1, (int) (frac * words.length));
            }
        }

        // Quantize entrance animation phase into 6 crisp steps during the first 240ms to preserve zero-GC caching
        long elapsedUs = Math.max(0L, presentationTimeUs - cue.startUs);
        int animBucket = (!"none".equals(animation) && elapsedUs < 240_000L) ? (int) (elapsedUs / 40_000L) : 6;
        String stateKey = activeIdx + ":" + activeWordIdx + ":" + animBucket;
        if (stateKey.equals(lastRenderedKey)) {
            return cachedBitmap;
        }
        lastRenderedKey = stateKey;
        cachedCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR);

        float scale = Math.min(width, height) / 720f;
        float primaryPx = Math.max(18f, fontSize * scale);
        float secondaryPx = Math.max(15f, fontSize * 0.84f * scale);
        float safeFrac = Math.max(0.02f, safeAreaPct / 100f);
        float effectiveMaxPct = Math.min(maxWidthPct, 100f - safeAreaPct * 2f);
        int usableW = Math.max(160, Math.round(width * (Math.max(40f, Math.min(94f, effectiveMaxPct)) / 100f)));
        BgOverride ov = cue.bgOverride;
        boolean effBgEnabled = ov != null ? ov.enabled : bgEnabled;
        int effBgColor = ov != null ? ov.color : bgColor;
        float effBgOpacity = ov != null ? ov.opacity : bgOpacity;
        float effPadX = (ov != null ? ov.paddingX : bgPaddingX) * scale;
        float effPadY = (ov != null ? ov.paddingY : bgPaddingY) * scale;
        float effRadius = (ov != null ? ov.borderRadius : bgBorderRadius) * scale;
        float drawPadX = effBgEnabled ? effPadX : 4f * scale;
        float drawPadY = effBgEnabled ? effPadY : 2f * scale;

        CharSequence primarySeq = buildStyledSequence(fullPrimary, activeWordIdx);
        StaticLayout primaryLayout = buildLayout(primarySeq, primaryPx, usableW, primaryRtl, textColor, false, textGradientEnabled);
        StaticLayout primaryStroke = outlineWidth > 0.25f
                ? buildLayout(fullPrimary, primaryPx, usableW, primaryRtl, outlineColor, true, false)
                : null;

        StaticLayout secondaryLayout = showSecondary
                ? buildLayout(cue.originalText, secondaryPx, usableW, sourceRtl, secondaryColor, false, false)
                : null;
        StaticLayout secondaryStroke = (showSecondary && outlineWidth > 0.25f)
                ? buildLayout(cue.originalText, secondaryPx, usableW, sourceRtl, outlineColor, true, false)
                : null;

        float primaryBlockH = primaryLayout.getHeight() + drawPadY * 2f;
        float secondaryBlockH = secondaryLayout != null ? (secondaryLayout.getHeight() + drawPadY * 2f) : 0f;
        float gap = secondaryLayout != null ? (12f * scale) : 0f;
        float totalBlockH = primaryBlockH + secondaryBlockH + gap;

        float safeTop = height * safeFrac;
        float safeBottom = height * (1f - safeFrac);
        float bottomY;
        if ("top".equals(alignment)) {
            float topY = Math.max(safeTop, (positionYPct / 100f) * height);
            bottomY = Math.min(safeBottom, topY + totalBlockH);
        } else if ("middle".equals(alignment)) {
            bottomY = Math.min(safeBottom, Math.max(safeTop + totalBlockH, (positionYPct / 100f) * height + totalBlockH / 2f));
        } else {
            bottomY = Math.min(safeBottom, Math.max(safeTop + totalBlockH, (positionYPct / 100f) * height));
        }

        // Apply subtle entrance animation transform (matching Web preview & FFmpeg parity)
        float animT = Math.min(1f, animBucket / 6f);
        float animScale = 1f;
        float animDy = 0f;
        if (animBucket < 6) {
            if ("pop".equals(animation) || "karaoke".equals(animation)) {
                animScale = 0.88f + 0.12f * animT;
            } else if ("bounce".equals(animation)) {
                animScale = animT < 0.7f ? (0.85f + 0.22f * (animT / 0.7f)) : (1.07f - 0.07f * ((animT - 0.7f) / 0.3f));
            } else if ("scale".equals(animation)) {
                animScale = 0.93f + 0.07f * animT;
            } else if ("slide".equals(animation)) {
                animDy = (1f - animT) * 18f * scale;
            }
        }

        cachedCanvas.save();
        if (animScale != 1f || animDy != 0f) {
            cachedCanvas.translate(0f, animDy);
            cachedCanvas.scale(animScale, animScale, width / 2f, bottomY - totalBlockH / 2f);
        }

        // Draw primary block at bottom
        drawBlock(primaryLayout, primaryStroke, bottomY - primaryBlockH, drawPadX, drawPadY, effBgEnabled, effBgColor, effBgOpacity, effRadius);

        // Draw secondary (original Arabic/Urdu) cleanly stacked above without overlap
        if (secondaryLayout != null) {
            drawBlock(secondaryLayout, secondaryStroke, bottomY - primaryBlockH - gap - secondaryBlockH, drawPadX, drawPadY, effBgEnabled, effBgColor, effBgOpacity, effRadius);
        }

        cachedCanvas.restore();
        return cachedBitmap;
    }

    private String applyTextTransform(String text, boolean isRtl) {
        if (text == null || text.isEmpty() || isRtl) return text != null ? text : "";
        if ("uppercase".equalsIgnoreCase(textTransform)) return text.toUpperCase(java.util.Locale.ROOT);
        if ("title".equalsIgnoreCase(textTransform)) {
            String[] words = text.split("\\s+");
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < words.length; i++) {
                String w = words[i];
                if (!w.isEmpty()) {
                    sb.append(Character.toUpperCase(w.charAt(0))).append(w.length() > 1 ? w.substring(1) : "");
                }
                if (i < words.length - 1) sb.append(' ');
            }
            return sb.toString();
        }
        return text;
    }

    private CharSequence buildStyledSequence(String text, int activeWordIdx) {
        if (activeWordIdx < 0 || text.isEmpty()) return text;
        String[] parts = text.split("\\s+");
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int i = 0; i < parts.length; i++) {
            int start = sb.length();
            sb.append(parts[i]);
            int end = sb.length();
            if (i == activeWordIdx) {
                sb.setSpan(new ForegroundColorSpan(highlightColor), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                if (wordPillColor != 0) {
                    sb.setSpan(new BackgroundColorSpan(wordPillColor), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
            }
            if (i < parts.length - 1) sb.append(' ');
        }
        return sb;
    }

    private StaticLayout buildLayout(
            CharSequence text,
            float textPx,
            int maxWidth,
            boolean isRtl,
            int color,
            boolean isStroke,
            boolean useGradient
    ) {
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        paint.setTextSize(textPx);
        paint.setTypeface(Typeface.create(Typeface.SANS_SERIF, bold ? Typeface.BOLD : Typeface.NORMAL));
        paint.setColor(color);
        if (!isRtl && letterSpacingPx > 0.05f) {
            paint.setLetterSpacing(letterSpacingPx / Math.max(12f, textPx));
        }
        if (isStroke) {
            float scale = Math.min(width, height) / 720f;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Math.max(1.5f, outlineWidth * scale * 2.0f));
            paint.setStrokeJoin(Paint.Join.ROUND);
        } else {
            paint.setStyle(Paint.Style.FILL);
            if (useGradient) {
                paint.setShader(new LinearGradient(0f, 0f, 0f, textPx * 1.4f, textGradientStart, textGradientEnd, Shader.TileMode.CLAMP));
            }
            if (shadowDepth > 0.2f) {
                float scale = Math.min(width, height) / 720f;
                paint.setShadowLayer(shadowDepth * scale * 1.8f, 0f, shadowDepth * scale, Color.argb(210, 0, 0, 0));
            }
        }
        return StaticLayout.Builder.obtain(text, 0, text.length(), paint, maxWidth)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setTextDirection(isRtl ? TextDirectionHeuristics.RTL : TextDirectionHeuristics.LTR)
                .setIncludePad(false)
                .setMaxLines(maxLines)
                .setLineSpacing(0f, 1.18f)
                .build();
    }

    private void drawBlock(
            StaticLayout fillLayout,
            StaticLayout strokeLayout,
            float blockTopY,
            float padX,
            float padY,
            boolean drawBg,
            int boxColor,
            float boxOpacity,
            float boxRadius
    ) {
        float maxLineW = 0f;
        for (int i = 0; i < fillLayout.getLineCount(); i++) {
            maxLineW = Math.max(maxLineW, fillLayout.getLineWidth(i));
        }
        float centerX = width / 2f;
        float blockH = fillLayout.getHeight() + padY * 2f;

        if (drawBg && boxOpacity > 0.01f && maxLineW > 4f) {
            Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            bgPaint.setColor(Color.argb(
                    Math.round(boxOpacity * 255f),
                    Color.red(boxColor),
                    Color.green(boxColor),
                    Color.blue(boxColor)
            ));
            RectF rect = new RectF(
                    Math.max(8f, centerX - maxLineW / 2f - padX),
                    blockTopY,
                    Math.min(width - 8f, centerX + maxLineW / 2f + padX),
                    blockTopY + blockH
            );
            float rad = Math.min(boxRadius, Math.min(rect.width(), rect.height()) / 2f);
            cachedCanvas.drawRoundRect(rect, rad, rad, bgPaint);
        }

        float drawX = (width - fillLayout.getWidth()) / 2f;
        cachedCanvas.save();
        cachedCanvas.translate(drawX, blockTopY + padY);
        if (strokeLayout != null) {
            strokeLayout.draw(cachedCanvas);
        }
        fillLayout.draw(cachedCanvas);
        cachedCanvas.restore();
    }

    @Override
    public void release() throws androidx.media3.common.VideoFrameProcessingException {
        super.release();
        if (cachedBitmap != null && !cachedBitmap.isRecycled()) {
            cachedBitmap.recycle();
        }
        cachedBitmap = null;
        cachedCanvas = null;
        lastRenderedKey = null;
    }
}
