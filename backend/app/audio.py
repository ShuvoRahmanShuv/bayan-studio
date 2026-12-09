from __future__ import annotations

import json
import math
import shutil
import subprocess
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.providers.base import JobCancelledError


class MediaValidationError(ValueError):
    """Raised when an uploaded file is unreadable, corrupted, or has no audio track."""


@dataclass(frozen=True)
class MediaInfo:
    duration_sec: float
    has_audio: bool
    has_video: bool
    audio_codec: str | None
    sample_rate: int | None
    channels: int | None
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    video_codec: str | None = None


@dataclass(frozen=True)
class AudioChunk:
    index: int
    path: Path
    start_offset_sec: float
    duration_sec: float
    is_temporary: bool


def check_ffmpeg_tools() -> tuple[bool, bool]:
    return shutil.which("ffmpeg") is not None, shutil.which("ffprobe") is not None


def _parse_positive_float(raw: object) -> float | None:
    if raw is None:
        return None
    try:
        val = float(str(raw))
    except (TypeError, ValueError):
        return None
    if not math.isfinite(val) or val <= 0.0:
        return None
    return val


def probe_media(media_path: Path) -> MediaInfo:
    if not media_path.exists() or media_path.stat().st_size == 0:
        raise MediaValidationError("Uploaded file is empty or missing.")

    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise MediaValidationError("ffprobe is not installed or not on PATH.")

    proc = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            str(media_path),
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if proc.returncode != 0:
        stderr_hint = (proc.stderr or "").strip().splitlines()
        detail = stderr_hint[-1] if stderr_hint else "Unrecognized or corrupted media stream."
        raise MediaValidationError(f"Could not read media file: {detail}")

    try:
        payload = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise MediaValidationError("ffprobe returned invalid metadata.") from exc

    streams = payload.get("streams") or []
    fmt = payload.get("format") or {}

    audio_streams = [s for s in streams if s.get("codec_type") == "audio"]
    video_streams = [
        s
        for s in streams
        if s.get("codec_type") == "video"
        and not bool((s.get("disposition") or {}).get("attached_pic"))
    ]

    if not audio_streams:
        raise MediaValidationError("This file contains no audio track to transcribe.")

    primary_audio = audio_streams[0]
    duration = _parse_positive_float(fmt.get("duration")) or _parse_positive_float(
        primary_audio.get("duration")
    )
    if duration is None:
        # Some browser WebM/Opus recordings omit container duration until decoded; measure via ffmpeg null sink.
        duration = _measure_duration_via_decode(media_path)
    if duration is None or duration <= 0.05:
        raise MediaValidationError("Audio stream is too short or corrupted (duration <= 0.05s).")

    sample_rate_raw = primary_audio.get("sample_rate")
    sample_rate = int(sample_rate_raw) if str(sample_rate_raw or "").isdigit() else None
    channels_raw = primary_audio.get("channels")
    channels = int(channels_raw) if isinstance(channels_raw, int) else None

    v_width: int | None = None
    v_height: int | None = None
    v_fps: float | None = None
    v_codec: str | None = None
    if video_streams:
        pv = video_streams[0]
        if isinstance(pv.get("width"), int) and pv["width"] > 0:
            v_width = int(pv["width"])
        if isinstance(pv.get("height"), int) and pv["height"] > 0:
            v_height = int(pv["height"])
        v_codec = str(pv.get("codec_name") or "") or None
        raw_fps = str(pv.get("avg_frame_rate") or pv.get("r_frame_rate") or "")
        if "/" in raw_fps:
            num_s, den_s = raw_fps.split("/", 1)
            try:
                num_v, den_v = float(num_s), float(den_s)
                if den_v > 0 and num_v > 0:
                    fps_calc = num_v / den_v
                    if 1.0 <= fps_calc <= 240.0:
                        v_fps = round(fps_calc, 3)
            except ValueError:
                pass

    return MediaInfo(
        duration_sec=round(duration, 3),
        has_audio=True,
        has_video=len(video_streams) > 0,
        audio_codec=str(primary_audio.get("codec_name") or "") or None,
        sample_rate=sample_rate,
        channels=channels,
        width=v_width,
        height=v_height,
        fps=v_fps,
        video_codec=v_codec,
    )


def _measure_duration_via_decode(media_path: Path) -> float | None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return None
    proc = subprocess.run(
        [ffmpeg, "-v", "info", "-i", str(media_path), "-f", "null", "-"],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    # Parse last "time=HH:MM:SS.xx" line from ffmpeg stderr.
    stderr = proc.stderr or ""
    last_sec: float | None = None
    for token in stderr.split():
        if token.startswith("time="):
            parts = token[5:].split(":")
            if len(parts) == 3:
                try:
                    last_sec = float(parts[0]) * 3600 + float(parts[1]) * 60 + float(parts[2])
                except ValueError:
                    continue
    return last_sec


def _run_ffmpeg_cancellable(
    args: list[str],
    cancel_check: Callable[[], bool] | None = None,
    timeout_sec: float = 300.0,
) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise MediaValidationError("ffmpeg is not installed or not on PATH.")

    proc = subprocess.Popen(
        [ffmpeg, *args],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    started = time.monotonic()
    while proc.poll() is None:
        if cancel_check and cancel_check():
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
            raise JobCancelledError("Job cancelled during FFmpeg audio processing.")
        if time.monotonic() - started > timeout_sec:
            proc.kill()
            raise MediaValidationError("FFmpeg audio processing timed out.")
        time.sleep(0.08)

    _, stderr = proc.communicate()
    if proc.returncode != 0:
        lines = [line.strip() for line in (stderr or "").splitlines() if line.strip()]
        tail = lines[-1] if lines else "FFmpeg exited with a non-zero status."
        raise MediaValidationError(f"Audio extraction failed: {tail}")


def extract_pcm_wav(
    input_path: Path,
    output_wav_path: Path,
    cancel_check: Callable[[], bool] | None = None,
) -> float:
    """Decode any audio/video container to lossless 16 kHz mono 16-bit PCM WAV."""
    output_wav_path.parent.mkdir(parents=True, exist_ok=True)
    _run_ffmpeg_cancellable(
        [
            "-y",
            "-v",
            "error",
            "-i",
            str(input_path),
            "-vn",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-ac",
            "1",
            str(output_wav_path),
        ],
        cancel_check=cancel_check,
    )
    if not output_wav_path.exists() or output_wav_path.stat().st_size <= 44:
        raise MediaValidationError("Extracted PCM audio was empty.")

    # Exact duration of 16 kHz mono 16-bit PCM WAV = (bytes - 44) / (16000 * 2).
    pcm_bytes = max(0, output_wav_path.stat().st_size - 44)
    return round(pcm_bytes / 32000.0, 3)


def split_wav_chunks(
    wav_path: Path,
    duration_sec: float,
    chunk_dir: Path,
    chunk_duration_sec: int,
    overlap_sec: int,
    cancel_check: Callable[[], bool] | None = None,
) -> list[AudioChunk]:
    """Split long 16 kHz mono WAV audio into overlapping chunks for bounded processing."""
    if duration_sec <= chunk_duration_sec + 4.0:
        return [
            AudioChunk(
                index=0,
                path=wav_path,
                start_offset_sec=0.0,
                duration_sec=duration_sec,
                is_temporary=False,
            )
        ]

    chunk_dir.mkdir(parents=True, exist_ok=True)
    stride = max(5.0, float(chunk_duration_sec - overlap_sec))
    chunks: list[AudioChunk] = []
    offset = 0.0
    idx = 0

    while offset < duration_sec - 0.25:
        if cancel_check and cancel_check():
            raise JobCancelledError("Job cancelled while preparing audio chunks.")
        seg_len = min(float(chunk_duration_sec), duration_sec - offset)
        if seg_len < 0.25:
            break
        out_path = chunk_dir / f"chunk_{idx:04d}.wav"
        _run_ffmpeg_cancellable(
            [
                "-y",
                "-v",
                "error",
                "-ss",
                f"{offset:.3f}",
                "-t",
                f"{seg_len:.3f}",
                "-i",
                str(wav_path),
                "-acodec",
                "pcm_s16le",
                "-ar",
                "16000",
                "-ac",
                "1",
                str(out_path),
            ],
            cancel_check=cancel_check,
        )
        chunks.append(
            AudioChunk(
                index=idx,
                path=out_path,
                start_offset_sec=round(offset, 3),
                duration_sec=round(seg_len, 3),
                is_temporary=True,
            )
        )
        if offset + seg_len >= duration_sec - 0.05:
            break
        offset += stride
        idx += 1

    return chunks
