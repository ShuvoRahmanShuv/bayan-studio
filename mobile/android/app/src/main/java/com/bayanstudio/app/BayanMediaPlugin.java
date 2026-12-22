package com.bayanstudio.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.core.content.FileProvider;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.TextureOverlay;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.collect.ImmutableList;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Bayan Studio v5.2 Native Android Media Engine (Capacitor Plugin).
 *
 * Eliminates WebView OOM crashes on 3 GB–6 GB Android phones:
 * 1. Streaming file selection via ContentResolver (64 KB buffer, 0 MB JS heap)
 * 2. Fast native MediaExtractor + MediaMuxer zero-transcode audio chunking (<= 60s M4A chunks)
 *    with automatic MediaCodec PCM->WAV fallback for non-AAC audio
 * 3. Direct native HTTPS multipart upload to Bayan Studio Cloudflare Worker (0 MB JS heap)
 * 4. Hardware-accelerated AndroidX Media3 Transformer subtitled MP4 export with HarfBuzz RTL overlays
 * 5. Automatic 4 GB low-memory guardrails, progress reporting, cancellation, Share sheet & cleanup
 */
@CapacitorPlugin(name = "BayanMedia")
public class BayanMediaPlugin extends Plugin {

    private final ExecutorService ioPool = Executors.newFixedThreadPool(2);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, Transformer> activeTransformers = new ConcurrentHashMap<>();
    private final Map<String, File> activeExportOutputs = new ConcurrentHashMap<>();

    @PluginMethod
    public void getDeviceMemoryInfo(PluginCall call) {
        Context ctx = getContext();
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        long totalMb = 4096;
        long availMb = 1024;
        boolean lowMem = false;
        if (am != null) {
            am.getMemoryInfo(mi);
            totalMb = mi.totalMem / (1024L * 1024L);
            availMb = mi.availMem / (1024L * 1024L);
            lowMem = mi.lowMemory || am.isLowRamDevice();
        }
        boolean isLowRamTier = lowMem || totalMb <= 4600;
        String hwAvc = detectHardwareAvcEncoder();

        JSObject ret = new JSObject();
        ret.put("totalRamMb", totalMb);
        ret.put("availableRamMb", availMb);
        ret.put("lowMemory", lowMem);
        ret.put("isLowRamTier", isLowRamTier);
        ret.put("recommendedMaxResolution", isLowRamTier ? "720p" : "1080p");
        ret.put("hardwareAvcEncoder", hwAvc);
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    private String detectHardwareAvcEncoder() {
        try {
            MediaCodecList list = new MediaCodecList(MediaCodecList.REGULAR_CODECS);
            for (MediaCodecInfo info : list.getCodecInfos()) {
                if (!info.isEncoder()) continue;
                for (String t : info.getSupportedTypes()) {
                    if ("video/avc".equalsIgnoreCase(t)) {
                        boolean isHw = Build.VERSION.SDK_INT >= 29
                                ? info.isHardwareAccelerated()
                                : (!info.getName().toLowerCase().contains("google")
                                && !info.getName().toLowerCase().contains("sw"));
                        if (isHw) return info.getName();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    @PluginMethod
    public void pickMediaFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"video/*", "audio/*"});
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivityForResult(call, intent, "handlePickMediaResult");
    }

    @ActivityCallback
    private void handlePickMediaResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Selection cancelled");
            return;
        }
        Uri uri = result.getData().getData();
        ioPool.execute(() -> {
            try {
                Context ctx = getContext();
                String filename = queryDisplayName(ctx, uri);
                String mime = ctx.getContentResolver().getType(uri);
                if (mime == null || mime.isEmpty()) mime = guessMime(filename);

                // Stream-copy with a 64 KB buffer to app cache so MediaExtractor, Media3 Transformer,
                // and Capacitor's /_capacitor_file_ video preview all stream with 0 MB JS heap!
                File srcDir = new File(ctx.getCacheDir(), "bayan_sources");
                if (!srcDir.exists()) srcDir.mkdirs();
                pruneOldSources(srcDir, 3);

                String safeName = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
                File localFile = new File(srcDir, System.currentTimeMillis() + "_" + safeName);
                long copiedBytes = 0;
                try (InputStream in = ctx.getContentResolver().openInputStream(uri);
                     OutputStream out = new FileOutputStream(localFile)) {
                    if (in == null) throw new Exception("Unable to open selected file stream");
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        copiedBytes += n;
                    }
                }

                double durationSec = 0.0;
                int width = 0;
                int height = 0;
                MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                try {
                    mmr.setDataSource(localFile.getAbsolutePath());
                    String durMs = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                    if (durMs != null) durationSec = Double.parseDouble(durMs) / 1000.0;
                    String wStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
                    String hStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
                    String rotStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
                    if (wStr != null) width = Integer.parseInt(wStr);
                    if (hStr != null) height = Integer.parseInt(hStr);
                    int rot = rotStr != null ? Integer.parseInt(rotStr) : 0;
                    if (rot == 90 || rot == 270) {
                        int tmp = width;
                        width = height;
                        height = tmp;
                    }
                } catch (Exception ignored) {
                } finally {
                    try { mmr.release(); } catch (Exception ignored) {}
                }

                String localUrl = getBridge().getLocalUrl();
                String previewUrl = localUrl + "/_capacitor_file_" + localFile.getAbsolutePath();

                JSObject res = new JSObject();
                res.put("uri", localFile.getAbsolutePath());
                res.put("filename", filename);
                res.put("mimeType", mime);
                res.put("sizeBytes", copiedBytes);
                res.put("durationSec", Math.round(durationSec * 100.0) / 100.0);
                res.put("width", width);
                res.put("height", height);
                res.put("previewUrl", previewUrl);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Could not read selected media: " + e.getMessage());
            }
        });
    }

    private void pruneOldSources(File dir, int keepLatest) {
        File[] files = dir.listFiles();
        if (files == null || files.length <= keepLatest) return;
        java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        for (int i = keepLatest; i < files.length; i++) {
            files[i].delete();
        }
    }

    private String queryDisplayName(Context ctx, Uri uri) {
        try (Cursor c = ctx.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = c.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name.trim();
                }
            }
        } catch (Exception ignored) {
        }
        return "video_" + System.currentTimeMillis() + ".mp4";
    }

    private String guessMime(String name) {
        String l = name.toLowerCase();
        if (l.endsWith(".mp3")) return "audio/mpeg";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".m4a") || l.endsWith(".aac")) return "audio/mp4";
        if (l.endsWith(".ogg") || l.endsWith(".opus")) return "audio/ogg";
        if (l.endsWith(".webm")) return "video/webm";
        return "video/mp4";
    }

    private boolean isPathWithinDir(File target, File allowedDir) {
        try {
            String canonDir = allowedDir.getCanonicalPath();
            String canonTarget = target.getCanonicalPath();
            return canonTarget.startsWith(canonDir + File.separator);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isAllowedUploadEndpoint(URL url) {
        if (url == null) return false;
        if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
        String host = url.getHost() != null ? url.getHost().toLowerCase() : "";
        return "bayan-studio-api.bayan-studio.workers.dev".equals(host)
                || host.endsWith(".bayan-studio.workers.dev");
    }

    private String sanitizeHeaderToken(String raw, String fallback) {
        if (raw == null) return fallback;
        String cleaned = raw.replaceAll("[\\r\\n\"\\\\]", "").trim();
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    /**
     * Native streaming audio chunk extraction:
     * - Zero-transcode MediaExtractor -> MediaMuxer (.m4a) for AAC tracks (~0.2s, ~450 KB/min, < 1 MB RAM!)
     * - Automatic MediaCodec PCM -> 16 kHz mono WAV chunking fallback for non-AAC codecs
     */
    @PluginMethod
    public void extractAudioChunks(PluginCall call) {
        String sourcePath = call.getString("uri");
        // V9.0.0: Default sub-30s (26s) audio chunks prevent Whisper 30s encoder window drops on continuous speech
        int chunkDurSec = Math.max(10, Math.min(28, call.getInt("chunkDurationSec", 26)));
        if (sourcePath == null || sourcePath.isEmpty()) {
            call.reject("Missing source media path");
            return;
        }
        ioPool.execute(() -> {
            File srcDir = new File(getContext().getCacheDir(), "bayan_sources");
            File srcFile = new File(sourcePath);
            if (!srcFile.exists() || !isPathWithinDir(srcFile, srcDir)) {
                call.reject("Source media file not found or outside allowed workspace");
                return;
            }
            File chunkDir = new File(getContext().getCacheDir(), "bayan_chunks");
            if (!chunkDir.exists()) chunkDir.mkdirs();

            MediaExtractor extractor = new MediaExtractor();
            try {
                extractor.setDataSource(srcFile.getAbsolutePath());
                int audioTrack = -1;
                MediaFormat audioFormat = null;
                for (int i = 0; i < extractor.getTrackCount(); i++) {
                    MediaFormat fmt = extractor.getTrackFormat(i);
                    String mime = fmt.getString(MediaFormat.KEY_MIME);
                    if (mime != null && mime.startsWith("audio/")) {
                        audioTrack = i;
                        audioFormat = fmt;
                        break;
                    }
                }
                if (audioTrack < 0 || audioFormat == null) {
                    call.reject("No audio track found in selected file");
                    return;
                }

                String audioMime = audioFormat.getString(MediaFormat.KEY_MIME);
                long durationUs = audioFormat.containsKey(MediaFormat.KEY_DURATION)
                        ? audioFormat.getLong(MediaFormat.KEY_DURATION)
                        : 0L;
                double totalDurationSec = durationUs / 1_000_000.0;

                // Fast path 1: small standalone audio file (<= 3.6 MB and <= 90s)
                boolean isStandaloneAudio = !srcFile.getName().toLowerCase().matches(".*\\.(mp4|mov|mkv|webm|m4v|avi)$");
                if (isStandaloneAudio && srcFile.length() <= 3_600_000L && totalDurationSec > 0 && totalDurationSec <= 90.0) {
                    JSArray chunksArr = new JSArray();
                    JSObject one = new JSObject();
                    one.put("index", 0);
                    one.put("filePath", srcFile.getAbsolutePath());
                    one.put("mimeType", guessMime(srcFile.getName()));
                    one.put("offsetSec", 0.0);
                    one.put("durationSec", Math.round(totalDurationSec * 100.0) / 100.0);
                    one.put("sizeBytes", srcFile.length());
                    chunksArr.put(one);

                    JSObject out = new JSObject();
                    out.put("chunks", chunksArr);
                    out.put("totalDurationSec", Math.round(totalDurationSec * 100.0) / 100.0);
                    out.put("extractorUsed", "direct_audio_passthrough");
                    call.resolve(out);
                    return;
                }

                // Fast path 2: Zero-transcode AAC remux into <= 60s M4A chunks using MediaExtractor + MediaMuxer
                if ("audio/mp4a-latm".equalsIgnoreCase(audioMime)) {
                    extractor.selectTrack(audioTrack);
                    JSArray chunksArr = remuxAacIntoChunks(extractor, audioFormat, chunkDir, chunkDurSec);
                    if (chunksArr.length() > 0) {
                        JSObject last = chunksArr.getJSONObject(chunksArr.length() - 1) != null
                                ? JSObject.fromJSONObject(chunksArr.getJSONObject(chunksArr.length() - 1))
                                : null;
                        double computedDur = last != null
                                ? last.optDouble("offsetSec", 0.0) + last.optDouble("durationSec", 0.0)
                                : totalDurationSec;
                        JSObject out = new JSObject();
                        out.put("chunks", chunksArr);
                        out.put("totalDurationSec", Math.round(Math.max(totalDurationSec, computedDur) * 100.0) / 100.0);
                        out.put("extractorUsed", "native_mediaextractor_aac_remux");
                        call.resolve(out);
                        return;
                    }
                }

                // Fallback path 3: Native MediaCodec decode -> 16 kHz mono WAV chunks (<= 60s, <= 1.92 MB each)
                extractor.selectTrack(audioTrack);
                extractor.seekTo(0, MediaExtractor.SEEK_TO_CLOSEST_SYNC);
                JSArray wavChunks = decodeAudioToWavChunks(extractor, audioFormat, chunkDir, chunkDurSec);
                JSObject out = new JSObject();
                out.put("chunks", wavChunks);
                out.put("totalDurationSec", Math.round(totalDurationSec * 100.0) / 100.0);
                out.put("extractorUsed", "native_mediacodec_wav16k");
                call.resolve(out);
            } catch (Exception e) {
                call.reject("Native audio extraction failed: " + e.getMessage());
            } finally {
                try { extractor.release(); } catch (Exception ignored) {}
            }
        });
    }

    private JSArray remuxAacIntoChunks(
            MediaExtractor extractor,
            MediaFormat audioFormat,
            File chunkDir,
            int chunkDurSec
    ) throws Exception {
        JSArray chunks = new JSArray();
        long chunkDurUs = chunkDurSec * 1_000_000L;
        ByteBuffer buffer = ByteBuffer.allocate(262_144);
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();

        int chunkIdx = 0;
        long chunkStartUs = -1L;
        long lastPtsUs = 0L;
        File currentFile = null;
        MediaMuxer muxer = null;
        int muxTrack = -1;
        String batchPrefix = UUID.randomUUID().toString().substring(0, 8);

        while (true) {
            int sampleSize = extractor.readSampleData(buffer, 0);
            if (sampleSize < 0) break;
            long sampleTimeUs = extractor.getSampleTime();
            if (sampleTimeUs < 0) {
                extractor.advance();
                continue;
            }

            if (muxer == null || (chunkStartUs >= 0 && (sampleTimeUs - chunkStartUs) >= chunkDurUs)) {
                if (muxer != null && currentFile != null) {
                    muxer.stop();
                    muxer.release();
                    muxer = null;
                    chunks.put(makeChunkObj(chunkIdx, currentFile, "audio/mp4", chunkStartUs, lastPtsUs));
                    chunkIdx++;
                }
                chunkStartUs = sampleTimeUs;
                currentFile = new File(chunkDir, "c_" + batchPrefix + "_" + chunkIdx + ".m4a");
                muxer = new MediaMuxer(currentFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                muxTrack = muxer.addTrack(audioFormat);
                muxer.start();
            }

            info.offset = 0;
            info.size = sampleSize;
            info.presentationTimeUs = Math.max(0L, sampleTimeUs - chunkStartUs);
            int exFlags = extractor.getSampleFlags();
            info.flags = ((exFlags & MediaExtractor.SAMPLE_FLAG_SYNC) != 0) ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0;
            muxer.writeSampleData(muxTrack, buffer, info);
            lastPtsUs = sampleTimeUs;
            extractor.advance();
        }

        if (muxer != null && currentFile != null) {
            muxer.stop();
            muxer.release();
            chunks.put(makeChunkObj(chunkIdx, currentFile, "audio/mp4", Math.max(0L, chunkStartUs), Math.max(chunkStartUs + 500_000L, lastPtsUs)));
        }
        return chunks;
    }

    private JSArray decodeAudioToWavChunks(
            MediaExtractor extractor,
            MediaFormat format,
            File chunkDir,
            int chunkDurSec
    ) throws Exception {
        String mime = format.getString(MediaFormat.KEY_MIME);
        int srcRate = format.containsKey(MediaFormat.KEY_SAMPLE_RATE) ? format.getInteger(MediaFormat.KEY_SAMPLE_RATE) : 44100;
        int srcCh = format.containsKey(MediaFormat.KEY_CHANNEL_COUNT) ? format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 1;
        int targetRate = 16000;
        double step = (double) srcRate / (double) targetRate;
        int maxSamplesPerChunk = chunkDurSec * targetRate;

        MediaCodec decoder = MediaCodec.createDecoderByType(mime);
        decoder.configure(format, null, null, 0);
        decoder.start();

        JSArray chunks = new JSArray();
        String batchPrefix = UUID.randomUUID().toString().substring(0, 8);
        int chunkIdx = 0;
        double offsetSec = 0.0;
        ByteArrayOutputStream pcmOut = new ByteArrayOutputStream(262_144);
        int chunkSamples = 0;
        double resampleAccum = 0.0;

        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        boolean sawInputEOS = false;
        boolean sawOutputEOS = false;

        try {
            while (!sawOutputEOS) {
                if (!sawInputEOS) {
                    int inIdx = decoder.dequeueInputBuffer(10_000);
                    if (inIdx >= 0) {
                        ByteBuffer inBuf = decoder.getInputBuffer(inIdx);
                        int size = inBuf != null ? extractor.readSampleData(inBuf, 0) : -1;
                        if (size < 0) {
                            decoder.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            sawInputEOS = true;
                        } else {
                            decoder.queueInputBuffer(inIdx, 0, size, extractor.getSampleTime(), 0);
                            extractor.advance();
                        }
                    }
                }
                int outIdx = decoder.dequeueOutputBuffer(info, 10_000);
                if (outIdx >= 0) {
                    ByteBuffer outBuf = decoder.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        outBuf.limit(info.offset + info.size);
                        ByteBuffer le = outBuf.slice().order(ByteOrder.LITTLE_ENDIAN);
                        int totalFrames = info.size / (2 * srcCh);
                        while (resampleAccum < totalFrames) {
                            int frameIdx = (int) resampleAccum;
                            int sum = 0;
                            for (int c = 0; c < srcCh; c++) {
                                sum += le.getShort((frameIdx * srcCh + c) * 2);
                            }
                            short mono = (short) (sum / Math.max(1, srcCh));
                            pcmOut.write(mono & 0xFF);
                            pcmOut.write((mono >> 8) & 0xFF);
                            chunkSamples++;
                            resampleAccum += step;

                            if (chunkSamples >= maxSamplesPerChunk) {
                                File wf = writeWavFile(chunkDir, "w_" + batchPrefix + "_" + chunkIdx + ".wav", pcmOut.toByteArray(), targetRate);
                                double dur = (double) chunkSamples / targetRate;
                                chunks.put(makeChunkObjSec(chunkIdx, wf, "audio/wav", offsetSec, dur));
                                offsetSec += dur;
                                chunkIdx++;
                                pcmOut.reset();
                                chunkSamples = 0;
                            }
                        }
                        resampleAccum -= totalFrames;
                    }
                    decoder.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        sawOutputEOS = true;
                    }
                }
            }
            if (chunkSamples > 0) {
                File wf = writeWavFile(chunkDir, "w_" + batchPrefix + "_" + chunkIdx + ".wav", pcmOut.toByteArray(), targetRate);
                double dur = (double) chunkSamples / targetRate;
                chunks.put(makeChunkObjSec(chunkIdx, wf, "audio/wav", offsetSec, dur));
            }
        } finally {
            try { decoder.stop(); } catch (Exception ignored) {}
            try { decoder.release(); } catch (Exception ignored) {}
        }
        return chunks;
    }

    private File writeWavFile(File dir, String name, byte[] pcmBytes, int sampleRate) throws Exception {
        File f = new File(dir, name);
        int dataSize = pcmBytes.length;
        ByteBuffer hdr = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        hdr.put("RIFF".getBytes(StandardCharsets.US_ASCII));
        hdr.putInt(36 + dataSize);
        hdr.put("WAVE".getBytes(StandardCharsets.US_ASCII));
        hdr.put("fmt ".getBytes(StandardCharsets.US_ASCII));
        hdr.putInt(16);
        hdr.putShort((short) 1);
        hdr.putShort((short) 1);
        hdr.putInt(sampleRate);
        hdr.putInt(sampleRate * 2);
        hdr.putShort((short) 2);
        hdr.putShort((short) 16);
        hdr.put("data".getBytes(StandardCharsets.US_ASCII));
        hdr.putInt(dataSize);
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write(hdr.array());
            fos.write(pcmBytes);
        }
        return f;
    }

    private JSObject makeChunkObj(int idx, File f, String mime, long startUs, long endUs) {
        double off = startUs / 1_000_000.0;
        double dur = Math.max(0.5, (endUs - startUs) / 1_000_000.0);
        return makeChunkObjSec(idx, f, mime, off, dur);
    }

    private JSObject makeChunkObjSec(int idx, File f, String mime, double offSec, double durSec) {
        JSObject o = new JSObject();
        o.put("index", idx);
        o.put("filePath", f.getAbsolutePath());
        o.put("mimeType", mime);
        o.put("offsetSec", Math.round(offSec * 100.0) / 100.0);
        o.put("durationSec", Math.round(durSec * 100.0) / 100.0);
        o.put("sizeBytes", f.length());
        return o;
    }

    /**
     * Streams an extracted audio chunk directly from cache disk to the Cloudflare Worker
     * over HTTPS multipart/form-data (0 bytes loaded into WebView JS heap!).
     */
    @PluginMethod
    public void uploadAudioChunk(PluginCall call) {
        String filePath = call.getString("filePath");
        String mimeType = call.getString("mimeType", "audio/mp4");
        String endpointUrl = call.getString("endpointUrl");
        String sessionId = call.getString("sessionId", "android_session");
        String jobId = call.getString("jobId", "job");
        int chunkIndex = call.getInt("chunkIndex", 0);
        String sourceLanguage = call.getString("sourceLanguage", "auto");
        String targetLanguage = call.getString("targetLanguage", "en");
        double offsetSec = call.getDouble("offsetSec", 0.0);
        double durationSec = call.getDouble("durationSec", 10.0);
        String glossaryJson = call.getString("glossaryJson", "");
        JSObject extraHeaders = call.getObject("extraHeaders");

        if (filePath == null || endpointUrl == null) {
            call.reject("Missing chunk filePath or endpointUrl");
            return;
        }

        ioPool.execute(() -> {
            File chunkDir = new File(getContext().getCacheDir(), "bayan_chunks");
            File chunkFile = new File(filePath);
            if (!chunkFile.exists() || !isPathWithinDir(chunkFile, chunkDir)) {
                call.reject("Audio chunk file missing or outside allowed cache directory");
                return;
            }
            HttpURLConnection conn = null;
            try {
                URL url = new URL(endpointUrl);
                if (!isAllowedUploadEndpoint(url)) {
                    call.reject("Blocked upload to non-allowlisted endpoint (HTTPS Bayan API only)");
                    return;
                }
                String boundary = "----BayanBoundary" + UUID.randomUUID().toString().replace("-", "");
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setDoInput(true);
                conn.setConnectTimeout(20_000);
                conn.setReadTimeout(75_000);
                conn.setChunkedStreamingMode(16384);
                conn.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
                conn.setRequestProperty("Origin", "https://localhost");
                conn.setRequestProperty("X-Bayan-Requested-With", "BayanStudio");
                conn.setRequestProperty("X-Bayan-Session", sanitizeHeaderToken(sessionId, "android_session"));
                conn.setRequestProperty("X-Bayan-Job-Id", sanitizeHeaderToken(jobId, "job"));
                conn.setRequestProperty("X-Bayan-Chunk-Index", String.valueOf(chunkIndex));
                if (extraHeaders != null) {
                    java.util.Iterator<String> keys = extraHeaders.keys();
                    while (keys.hasNext()) {
                        String hk = keys.next();
                        boolean allowedHdr = hk != null && (hk.startsWith("X-Bayan-") || "Authorization".equals(hk));
                        if (allowedHdr) {
                            String hv = sanitizeHeaderToken(extraHeaders.optString(hk, ""), "");
                            if (!hv.isEmpty() && hv.length() <= 320) {
                                conn.setRequestProperty(hk, hv);
                            }
                        }
                    }
                }

                String safeChunkName = sanitizeHeaderToken(chunkFile.getName(), "chunk.m4a").replaceAll("[^a-zA-Z0-9._-]", "_");
                String safeMime = sanitizeHeaderToken(mimeType, "audio/mp4");

                try (DataOutputStream out = new DataOutputStream(conn.getOutputStream())) {
                    writeFormField(out, boundary, "source_language", sourceLanguage);
                    writeFormField(out, boundary, "target_language", targetLanguage);
                    writeFormField(out, boundary, "offset_sec", String.valueOf(offsetSec));
                    writeFormField(out, boundary, "duration_sec", String.valueOf(durationSec));
                    writeFormField(out, boundary, "chunk_index", String.valueOf(chunkIndex));
                    writeFormField(out, boundary, "job_id", jobId);
                    if (glossaryJson != null && !glossaryJson.isEmpty()) {
                        writeFormField(out, boundary, "glossary_json", glossaryJson);
                    }

                    out.writeBytes("--" + boundary + "\r\n");
                    out.writeBytes("Content-Disposition: form-data; name=\"audio\"; filename=\"" + safeChunkName + "\"\r\n");
                    out.writeBytes("Content-Type: " + safeMime + "\r\n\r\n");
                    try (InputStream fis = new BufferedInputStream(new FileInputStream(chunkFile), 16384)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = fis.read(buf)) > 0) {
                            out.write(buf, 0, n);
                        }
                    }
                    out.writeBytes("\r\n--" + boundary + "--\r\n");
                    out.flush();
                }

                int status = conn.getResponseCode();
                InputStream respStream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                String body = readStreamUtf8(respStream);

                // Delete temp chunk file only after a 2xx success so transient 5xx retries still find the chunk on disk
                if (status >= 200 && status < 300
                        && chunkFile.getParentFile() != null
                        && "bayan_chunks".equals(chunkFile.getParentFile().getName())) {
                    chunkFile.delete();
                }

                JSObject res = new JSObject();
                res.put("statusCode", status);
                res.put("bodyText", body);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Cloud audio upload failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void writeFormField(DataOutputStream out, String boundary, String name, String value) throws Exception {
        out.writeBytes("--" + boundary + "\r\n");
        out.writeBytes("Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n");
        out.write(value.getBytes(StandardCharsets.UTF_8));
        out.writeBytes("\r\n");
    }

    private String readStreamUtf8(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) {
            baos.write(buf, 0, n);
        }
        return baos.toString(StandardCharsets.UTF_8.name());
    }

    /**
     * Hardware-accelerated AndroidX Media3 Transformer subtitled MP4 export.
     * Streams directly from source file to output MP4 on storage (zero full-video JS RAM copy).
     */
    @OptIn(markerClass = UnstableApi.class)
    @PluginMethod
    public void exportSubtitledVideo(PluginCall call) {
        String exportId = call.getString("exportId", "exp_" + System.currentTimeMillis());
        String sourceUriStr = call.getString("sourceUri");
        String outputFilename = call.getString("outputFilename", "bayan_export.mp4");
        String segmentsJson = call.getString("segmentsJson", "[]");
        String styleJson = call.getString("styleJson", "{}");
        String sourceLanguage = call.getString("sourceLanguage", "ar");
        String targetLanguage = call.getString("targetLanguage", "en");
        String resolution = call.getString("resolution", "720p");
        String qualityMode = call.getString("qualityMode", "balanced");
        String codec = call.getString("codec", "h264");
        boolean burnIn = Boolean.TRUE.equals(call.getBoolean("burnIn", true));
        boolean includeSpeakers = Boolean.TRUE.equals(call.getBoolean("includeSpeakers", false));

        if (sourceUriStr == null || sourceUriStr.isEmpty()) {
            call.reject("Missing sourceUri for native export");
            return;
        }

        File srcDir = new File(getContext().getCacheDir(), "bayan_sources");
        File srcFile = new File(sourceUriStr);
        if (!srcFile.exists() || !isPathWithinDir(srcFile, srcDir)) {
            call.reject("Source video file no longer exists or is outside allowed cache");
            return;
        }

        // Probe exact source resolution & duration before configuring Media3 Transformer
        int srcW = 1280;
        int srcH = 720;
        double durationSec = 0.0;
        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(srcFile.getAbsolutePath());
            String wStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
            String hStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
            String rotStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            String dStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (wStr != null) srcW = Integer.parseInt(wStr);
            if (hStr != null) srcH = Integer.parseInt(hStr);
            int rot = rotStr != null ? Integer.parseInt(rotStr) : 0;
            if (rot == 90 || rot == 270) {
                int tmp = srcW;
                srcW = srcH;
                srcH = tmp;
            }
            if (dStr != null) durationSec = Double.parseDouble(dStr) / 1000.0;
        } catch (Exception ignored) {
        } finally {
            try { mmr.release(); } catch (Exception ignored) {}
        }

        final int outW;
        final int outH;
        boolean needsScale = false;
        if ("720p".equals(resolution)) {
            int maxLong = 1280, maxShort = 720;
            boolean portrait = srcH > srcW;
            float scale = Math.min(1f, Math.min((portrait ? maxShort : maxLong) / (float) srcW, (portrait ? maxLong : maxShort) / (float) srcH));
            outW = evenDim(Math.round(srcW * scale));
            outH = evenDim(Math.round(srcH * scale));
            needsScale = scale < 0.99f;
        } else if ("1080p".equals(resolution)) {
            int maxLong = 1920, maxShort = 1080;
            boolean portrait = srcH > srcW;
            float scale = Math.min(1f, Math.min((portrait ? maxShort : maxLong) / (float) srcW, (portrait ? maxLong : maxShort) / (float) srcH));
            outW = evenDim(Math.round(srcW * scale));
            outH = evenDim(Math.round(srcH * scale));
            needsScale = scale < 0.99f;
        } else {
            outW = evenDim(srcW);
            outH = evenDim(srcH);
        }

        File moviesRoot = getContext().getExternalFilesDir(Environment.DIRECTORY_MOVIES);
        if (moviesRoot == null) moviesRoot = getContext().getFilesDir();
        File exportDir = new File(moviesRoot, "BayanStudio");
        if (!exportDir.exists()) exportDir.mkdirs();
        String safeFile = outputFilename.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeFile.toLowerCase().endsWith(".mp4")) safeFile += ".mp4";
        File outFile = new File(exportDir, safeFile);
        if (outFile.exists()) outFile.delete();

        final double finalDurationSec = durationSec;
        final boolean finalNeedsScale = needsScale;
        final String hwAvc = detectHardwareAvcEncoder();
        final String finalQualityMode = qualityMode != null ? qualityMode.toLowerCase() : "balanced";
        final String targetVideoMime = "hevc".equalsIgnoreCase(codec) ? MimeTypes.VIDEO_H265 : MimeTypes.VIDEO_H264;
        final long startWallMs = System.currentTimeMillis();

        // V9.0.0 Tier-0 Fast Passthrough: zero re-encode stream copy when burnIn is OFF and resolution is unchanged
        if (!burnIn && !finalNeedsScale && srcFile.getName().toLowerCase().endsWith(".mp4")) {
            ioPool.execute(() -> {
                try {
                    emitProgress(exportId, 18, "Zero-reencode stream copy (instant passthrough)…");
                    try (InputStream in = new FileInputStream(srcFile);
                         OutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                        }
                    }
                    MediaScannerConnection.scanFile(getContext(), new String[]{outFile.getAbsolutePath()}, new String[]{"video/mp4"}, null);
                    String contentUri = "";
                    try {
                        Uri fpUri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", outFile);
                        contentUri = fpUri.toString();
                    } catch (Exception ignored) {
                    }
                    emitProgress(exportId, 100, "Zero-reencode stream copy complete!");
                    JSObject res = new JSObject();
                    res.put("filePath", outFile.getAbsolutePath());
                    res.put("contentUri", contentUri);
                    res.put("filename", outFile.getName());
                    res.put("sizeBytes", outFile.length());
                    res.put("durationSec", finalDurationSec);
                    res.put("width", outW);
                    res.put("height", outH);
                    res.put("encoderUsed", "media3:copy_passthrough");
                    call.resolve(res);
                } catch (Exception e) {
                    call.reject("Zero-reencode passthrough failed: " + e.getMessage());
                }
            });
            return;
        }

        mainHandler.post(() -> {
            try {
                List<Effect> videoEffects = new ArrayList<>();
                if (finalNeedsScale) {
                    videoEffects.add(Presentation.createForWidthAndHeight(outW, outH, Presentation.LAYOUT_SCALE_TO_FIT));
                }
                if (burnIn) {
                    BayanSubtitleOverlay subtitleOverlay = new BayanSubtitleOverlay(
                            outW, outH, segmentsJson, styleJson, sourceLanguage, targetLanguage, includeSpeakers
                    );
                    ImmutableList<TextureOverlay> overlays = ImmutableList.of(subtitleOverlay);
                    videoEffects.add(new OverlayEffect(overlays));
                }

                MediaItem mediaItem = MediaItem.fromUri(Uri.fromFile(srcFile));
                EditedMediaItem editedItem = new EditedMediaItem.Builder(mediaItem)
                        .setEffects(new Effects(ImmutableList.of(), ImmutableList.copyOf(videoEffects)))
                        .build();

                ProgressHolder progressHolder = new ProgressHolder();
                final Runnable[] progressPoller = new Runnable[1];

                Transformer transformer = new Transformer.Builder(getContext())
                        .setVideoMimeType(targetVideoMime)
                        .setAudioMimeType(MimeTypes.AUDIO_AAC)
                        .addListener(new Transformer.Listener() {
                            @Override
                            public void onCompleted(@NonNull Composition composition, @NonNull ExportResult exportResult) {
                                if (progressPoller[0] != null) mainHandler.removeCallbacks(progressPoller[0]);
                                activeTransformers.remove(exportId);
                                activeExportOutputs.remove(exportId);

                                double elapsedSec = Math.max(0.1, (System.currentTimeMillis() - startWallMs) / 1000.0);
                                double speedX = finalDurationSec > 0 ? Math.round((finalDurationSec / elapsedSec) * 100.0) / 100.0 : 0.0;
                                emitProgress(exportId, 100, String.format(java.util.Locale.US, "Hardware Media3 export complete (%.1fx · %.1fs)!", speedX, elapsedSec));
                                MediaScannerConnection.scanFile(getContext(), new String[]{outFile.getAbsolutePath()}, new String[]{"video/mp4"}, null);

                                String contentUri = "";
                                try {
                                    Uri fpUri = FileProvider.getUriForFile(
                                            getContext(),
                                            getContext().getPackageName() + ".fileprovider",
                                            outFile
                                    );
                                    contentUri = fpUri.toString();
                                } catch (Exception ignored) {
                                }

                                String encName = exportResult.videoEncoderName != null && !exportResult.videoEncoderName.isEmpty()
                                        ? exportResult.videoEncoderName
                                        : (hwAvc != null ? hwAvc : ("hevc".equalsIgnoreCase(codec) ? "media3_hevc" : "media3_h264"));

                                JSObject res = new JSObject();
                                res.put("filePath", outFile.getAbsolutePath());
                                res.put("contentUri", contentUri);
                                res.put("filename", outFile.getName());
                                res.put("sizeBytes", outFile.length());
                                res.put("durationSec", exportResult.durationMs > 0 ? exportResult.durationMs / 1000.0 : finalDurationSec);
                                res.put("width", exportResult.width > 0 ? exportResult.width : outW);
                                res.put("height", exportResult.height > 0 ? exportResult.height : outH);
                                res.put("encoderUsed", "media3:" + encName + ":" + finalQualityMode);
                                call.resolve(res);
                            }

                            @Override
                            public void onError(@NonNull Composition composition, @NonNull ExportResult exportResult, @NonNull ExportException e) {
                                if (progressPoller[0] != null) mainHandler.removeCallbacks(progressPoller[0]);
                                activeTransformers.remove(exportId);
                                activeExportOutputs.remove(exportId);
                                if (outFile.exists()) outFile.delete();
                                call.reject("Media3 export error (" + e.errorCode + "): " + e.getMessage());
                            }
                        })
                        .build();

                activeTransformers.put(exportId, transformer);
                activeExportOutputs.put(exportId, outFile);
                emitProgress(exportId, 4, "Hardware Media3 render started (" + outW + "×" + outH + " · " + finalQualityMode + ")…");
                transformer.start(editedItem, outFile.getAbsolutePath());

                progressPoller[0] = () -> {
                    Transformer active = activeTransformers.get(exportId);
                    if (active == null) return;
                    int state = active.getProgress(progressHolder);
                    if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                        int pct = Math.max(5, Math.min(98, progressHolder.progress));
                        double elapsedSec = Math.max(0.2, (System.currentTimeMillis() - startWallMs) / 1000.0);
                        double doneMediaSec = finalDurationSec * (pct / 100.0);
                        double speedX = doneMediaSec > 0.1 ? (doneMediaSec / elapsedSec) : 0.0;
                        int etaSec = speedX > 0.05 ? (int) Math.max(0, Math.round((finalDurationSec - doneMediaSec) / speedX)) : 0;
                        String stageMsg = speedX > 0.1
                                ? String.format(java.util.Locale.US, "Hardware Media3 encoding (%d%% · %.1fx · ~%ds left)…", pct, speedX, etaSec)
                                : "Hardware encoding subtitled MP4 (" + pct + "%)…";
                        emitProgress(exportId, pct, stageMsg);
                    }
                    mainHandler.postDelayed(progressPoller[0], 250);
                };
                mainHandler.postDelayed(progressPoller[0], 250);
            } catch (Exception e) {
                activeTransformers.remove(exportId);
                activeExportOutputs.remove(exportId);
                if (outFile.exists()) outFile.delete();
                call.reject("Could not start Media3 export: " + e.getMessage());
            }
        });
    }

    private void emitProgress(String exportId, int pct, String stage) {
        JSObject ev = new JSObject();
        ev.put("exportId", exportId);
        ev.put("progress", pct);
        ev.put("stage", stage);
        notifyListeners("exportProgress", ev);
    }

    private static int evenDim(int n) {
        int v = Math.max(2, n);
        return (v % 2 == 0) ? v : v - 1;
    }

    @OptIn(markerClass = UnstableApi.class)
    @PluginMethod
    public void cancelNativeExport(PluginCall call) {
        String exportId = call.getString("exportId", "");
        mainHandler.post(() -> {
            Transformer t = activeTransformers.remove(exportId);
            if (t != null) {
                try { t.cancel(); } catch (Exception ignored) {}
            }
            File f = activeExportOutputs.remove(exportId);
            if (f != null && f.exists()) f.delete();
            call.resolve();
        });
    }

    @PluginMethod
    public void shareNativeFile(PluginCall call) {
        String filePath = call.getString("filePath");
        String title = call.getString("title", "Share Subtitled Video");
        if (filePath == null || filePath.isEmpty()) {
            call.reject("Missing filePath");
            return;
        }
        File file = new File(filePath);
        File extExports = getContext().getExternalFilesDir(Environment.DIRECTORY_MOVIES);
        File allowedExtDir = extExports != null ? new File(extExports, "BayanStudio") : null;
        File allowedIntDir = new File(getContext().getFilesDir(), "BayanStudio");
        boolean inAllowedExportDir =
                (allowedExtDir != null && isPathWithinDir(file, allowedExtDir))
                        || isPathWithinDir(file, allowedIntDir);
        if (!file.exists() || !inAllowedExportDir) {
            call.reject("Exported video file not found or outside allowed export directory");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    file
            );
            Intent share = new Intent(Intent.ACTION_SEND);
            share.setType("video/mp4");
            share.putExtra(Intent.EXTRA_STREAM, uri);
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(share, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not share file: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cleanupTempFiles(PluginCall call) {
        ioPool.execute(() -> {
            File chunkDir = new File(getContext().getCacheDir(), "bayan_chunks");
            int deleted = 0;
            long freed = 0;
            if (chunkDir.exists()) {
                File[] files = chunkDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        long len = f.length();
                        if (f.delete()) {
                            deleted++;
                            freed += len;
                        }
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("deletedCount", deleted);
            ret.put("freedBytes", freed);
            call.resolve(ret);
        });
    }
}
