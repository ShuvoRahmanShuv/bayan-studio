from __future__ import annotations

import asyncio
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from app.ass_renderer import generate_ass_document
from app.audio import MediaValidationError, probe_media
from app.config import Settings
from app.exporter import export_segments
from app.style_presets import CaptionStyle
from app.storage import JobRepository

_SAFE_STEM_RE = re.compile(r"[^A-Za-z0-9._-]+")


def detect_video_encoders() -> dict[str, bool]:
    """Probe real FFmpeg H.264/HEVC encoder initialization & non-empty frame output on this host."""
    ffmpeg = shutil.which("ffmpeg")
    default_map = {
        "h264_qsv": False,
        "hevc_qsv": False,
        "h264_nvenc": False,
        "h264_amf": False,
        "h264_mf": False,
        "libx264": False,
    }
    if not ffmpeg:
        return default_map

    probe_cmds: dict[str, list[str]] = {
        "h264_qsv": ["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", "24", "-look_ahead", "0", "-pix_fmt", "nv12"],
        "hevc_qsv": ["-c:v", "hevc_qsv", "-preset", "veryfast", "-global_quality", "25", "-look_ahead", "0", "-pix_fmt", "nv12"],
        "h264_nvenc": ["-c:v", "h264_nvenc", "-preset", "p2", "-cq", "24", "-pix_fmt", "nv12"],
        "h264_amf": ["-c:v", "h264_amf", "-quality", "speed", "-pix_fmt", "nv12"],
        "h264_mf": ["-c:v", "h264_mf", "-rate_control", "quality", "-quality", "75", "-pix_fmt", "nv12"],
        "libx264": ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"],
    }
    results: dict[str, bool] = dict(default_map)
    for enc, enc_args in probe_cmds.items():
        proc = subprocess.run(
            [
                ffmpeg,
                "-hide_banner",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=320x180:rate=15:duration=0.2",
                *enc_args,
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        results[enc] = proc.returncode == 0
    return results


def _escape_ffmpeg_filter_path(path: Path) -> str:
    """Escape Windows path for FFmpeg libass filter syntax (forward slashes + escaped colon)."""
    s = str(path.resolve()).replace("\\", "/")
    s = s.replace(":", r"\:").replace("'", r"\'")
    return s


def _compute_output_dimensions(
    src_w: int,
    src_h: int,
    resolution: str,
) -> tuple[int, int, str | None]:
    """Compute even output dimensions and optional FFmpeg scale filter preserving aspect ratio."""
    w = max(2, src_w - (src_w % 2))
    h = max(2, src_h - (src_h % 2))
    if resolution == "original":
        scale = None if (w == src_w and h == src_h) else f"scale={w}:{h}"
        return w, h, scale

    target_short = 1080 if resolution == "1080p" else 720
    if w >= h:
        # Landscape or square: target height
        new_h = target_short
        new_w = max(2, int(round((w / max(1, h)) * new_h)))
        new_w -= new_w % 2
        return new_w, new_h, f"scale={new_w}:{new_h}:flags=lanczos"

    # Portrait 9:16 (Reels/Shorts/TikTok): target width
    new_w = target_short
    new_h = max(2, int(round((h / max(1, w)) * new_w)))
    new_h -= new_h % 2
    return new_w, new_h, f"scale={new_w}:{new_h}:flags=lanczos"


def estimate_export_size_mb(duration_sec: float, resolution: str, height: int = 720) -> float:
    dur = max(1.0, duration_sec)
    if resolution == "720p" or (resolution == "original" and height <= 720):
        bitrate_mbps = 2.6
    elif resolution == "1080p" or (resolution == "original" and height <= 1080):
        bitrate_mbps = 5.0
    else:
        bitrate_mbps = 8.5
    return round((dur * bitrate_mbps) / 8.0, 1)


class VideoExportManager:
    """Manages FFmpeg burned-in + soft-subtitle MP4 export queue with live progress & validation."""

    def __init__(self, settings: Settings, repo: JobRepository) -> None:
        self.settings = settings
        self.repo = repo
        self.encoders = detect_video_encoders()
        self._cancel_events: dict[str, threading.Event] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}

    def default_output_dir(self) -> Path:
        custom = self.repo.get_setting("export_output_dir")
        if custom:
            p = Path(custom)
            if p.parent.exists():
                p.mkdir(parents=True, exist_ok=True)
                return p
        self.settings.exports_dir.mkdir(parents=True, exist_ok=True)
        return self.settings.exports_dir

    @staticmethod
    def _validate_safe_output_dir(folder: str) -> Path:
        p = Path(folder).expanduser().resolve()
        norm = str(p).lower().replace("\\", "/")
        forbidden_prefixes = (
            "c:/windows",
            "c:/program files",
            "c:/programdata",
            "/etc",
            "/usr",
            "/bin",
            "/sbin",
            "/system",
            "/proc",
            "/sys",
        )
        if any(norm == pref or norm.startswith(pref + "/") for pref in forbidden_prefixes):
            raise ValueError("Cannot export videos into protected operating system directories.")
        return p

    def set_output_dir(self, folder: str) -> Path:
        p = self._validate_safe_output_dir(folder)
        p.mkdir(parents=True, exist_ok=True)
        self.repo.set_setting("export_output_dir", str(p))
        return p

    def submit_export(
        self,
        *,
        job_id: str,
        style: CaptionStyle,
        resolution: str = "original",
        encoder: str = "auto",
        quality_mode: str = "balanced",
        codec: str = "h264",
        burn_in: bool = True,
        soft_subtitles: bool = False,
        include_speakers: bool = False,
        output_dir: str | None = None,
    ) -> dict[str, Any]:
        job = self.repo.get_job_detail(job_id)
        if job is None:
            raise ValueError("Job not found.")
        if not job.segments:
            raise ValueError("Cannot export video: no subtitle segments exist for this project.")

        dest_dir = self._validate_safe_output_dir(output_dir) if output_dir else self.default_output_dir()
        dest_dir.mkdir(parents=True, exist_ok=True)

        export_id = uuid.uuid4().hex
        stem = _SAFE_STEM_RE.sub("_", Path(job.filename).stem).strip("._") or "bayan_video"
        stamp = time.strftime("%Y%m%d_%H%M%S")
        out_name = f"{stem}_{style.caption_mode}_{resolution}_{stamp}.mp4"
        out_path = dest_dir / out_name

        record = self.repo.create_export(
            export_id=export_id,
            job_id=job_id,
            output_path=out_path,
            resolution=resolution,
            encoder_requested=encoder,
            caption_mode=style.caption_mode,
            burn_in=burn_in,
            soft_subtitles=soft_subtitles,
            style_json=style.model_dump_json(),
        )

        cancel_ev = threading.Event()
        self._cancel_events[export_id] = cancel_ev
        task = asyncio.create_task(
            self._run_export(
                export_id=export_id,
                job_id=job_id,
                style=style,
                resolution=resolution,
                encoder_req=encoder,
                quality_mode=quality_mode,
                codec=codec,
                burn_in=burn_in,
                soft_subtitles=soft_subtitles,
                include_speakers=include_speakers,
                output_path=out_path,
                cancel_event=cancel_ev,
            )
        )
        self._tasks[export_id] = task

        def _cleanup(_done: asyncio.Task[None]) -> None:
            self._tasks.pop(export_id, None)
            self._cancel_events.pop(export_id, None)

        task.add_done_callback(_cleanup)
        return record

    def cancel_export(self, export_id: str) -> bool:
        ev = self._cancel_events.get(export_id)
        if ev is not None:
            ev.set()
            self.repo.update_export(
                export_id,
                status="cancelled",
                stage_message="Cancellation requested...",
            )
            return True
        return False

    async def shutdown(self) -> None:
        for ev in self._cancel_events.values():
            ev.set()
        pending = list(self._tasks.values())
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

    async def _run_export(
        self,
        *,
        export_id: str,
        job_id: str,
        style: CaptionStyle,
        resolution: str,
        encoder_req: str,
        quality_mode: str = "balanced",
        codec: str = "h264",
        burn_in: bool,
        soft_subtitles: bool,
        include_speakers: bool,
        output_path: Path,
        cancel_event: threading.Event,
    ) -> None:
        work_dir = self.settings.work_dir / f"export_{export_id}"
        work_dir.mkdir(parents=True, exist_ok=True)

        try:
            row = self.repo.get_job_row(job_id)
            detail = self.repo.get_job_detail(job_id)
            if row is None or detail is None:
                raise RuntimeError("Project no longer exists.")

            source_media = Path(str(row["stored_path"]))
            if not source_media.exists():
                raise RuntimeError("Source media file is missing on disk.")

            self.repo.update_export(
                export_id,
                status="rendering",
                stage_message="Preparing styled ASS subtitle script...",
                progress=5,
            )

            info = await asyncio.to_thread(probe_media, source_media)
            is_video = info.has_video and (info.width or 0) > 0 and (info.height or 0) > 0
            src_w = info.width if is_video and info.width else 1280
            src_h = info.height if is_video and info.height else 720
            out_w, out_h, scale_filter = _compute_output_dimensions(src_w, src_h, resolution)

            # 1. Compile ASS v4+ script with UTF-8 BOM for libass + HarfBuzz complex shaping
            ass_text = generate_ass_document(
                [s.model_dump() for s in detail.segments],
                style,
                play_res_x=out_w,
                play_res_y=out_h,
                source_language=detail.detected_language or detail.source_language,
                target_language=detail.target_language,
                include_speakers=include_speakers,
            )
            ass_path = work_dir / "captions.ass"
            ass_path.write_text(ass_text, encoding="utf-8-sig")

            # Optional soft subtitle SRT track
            srt_path: Path | None = None
            if soft_subtitles:
                track_map = {"translated": "english", "original": "original", "bilingual": "bilingual"}
                srt_content, _, _ = export_segments(
                    [s.model_dump() for s in detail.segments],
                    fmt="srt",
                    track=track_map.get(style.caption_mode, "english"),
                    include_speakers=include_speakers,
                )
                srt_path = work_dir / "soft_subtitles.srt"
                srt_path.write_text(srt_content, encoding="utf-8-sig")

            # Choose zero-reencode copy when burn_in=False & resolution="original", else real HW encoder chain
            if not burn_in and resolution == "original" and is_video:
                encoder_chain = ["copy", "h264_qsv", "libx264"] if self.encoders.get("h264_qsv") else ["copy", "libx264"]
            elif codec == "hevc" and self.encoders.get("hevc_qsv"):
                encoder_chain = ["hevc_qsv", "h264_qsv", "libx264"] if self.encoders.get("h264_qsv") else ["hevc_qsv", "libx264"]
            elif encoder_req == "cpu":
                encoder_chain = ["libx264"]
            elif encoder_req == "qsv":
                encoder_chain = [c for c in ("h264_qsv", "h264_mf", "libx264") if self.encoders.get(c)] or ["libx264"]
            else:
                encoder_chain = [c for c in ("h264_nvenc", "h264_qsv", "h264_amf", "h264_mf", "libx264") if self.encoders.get(c)] or ["libx264"]

            needs_complex_shaping = any(
                any(ord(ch) > 0x024F for ch in ((s.original_text or "") + (s.english_text or "")))
                for s in detail.segments
            )

            used_encoder = encoder_chain[0]
            last_error = ""
            rendered_ok = False

            for attempt_idx, enc in enumerate(encoder_chain):
                if cancel_event.is_set():
                    raise RuntimeError("CANCELLED")

                used_encoder = enc if attempt_idx == 0 else f"{enc} (fallback)"
                self.repo.update_export(
                    export_id,
                    encoder_used=used_encoder,
                    stage_message=f"Rendering subtitled MP4 ({out_w}×{out_h}, {used_encoder})...",
                    progress=10,
                )

                cmd = self._build_ffmpeg_command(
                    source_media=source_media,
                    is_video=is_video,
                    duration_sec=info.duration_sec,
                    audio_codec=info.audio_codec,
                    out_w=out_w,
                    out_h=out_h,
                    scale_filter=scale_filter,
                    ass_path=ass_path if burn_in else None,
                    srt_path=srt_path,
                    encoder=enc,
                    quality_mode=quality_mode,
                    needs_complex_shaping=needs_complex_shaping,
                    target_lang=detail.target_language,
                    output_path=output_path,
                )

                ok, err_msg = await asyncio.to_thread(
                    self._run_ffmpeg_with_progress,
                    cmd,
                    work_dir,
                    info.duration_sec,
                    export_id,
                    used_encoder,
                    cancel_event,
                )
                if ok:
                    rendered_ok = True
                    break
                last_error = err_msg
                if cancel_event.is_set():
                    raise RuntimeError("CANCELLED")

            if not rendered_ok:
                raise RuntimeError(f"FFmpeg render failed: {last_error}")

            # Mandatory post-render validation with ffprobe before declaring completion!
            self.repo.update_export(
                export_id,
                stage_message="Validating exported MP4 streams with ffprobe...",
                progress=97,
            )
            if not output_path.exists() or output_path.stat().st_size < 1024:
                raise RuntimeError("Exported MP4 file is missing or unexpectedly empty.")

            verified_info = await asyncio.to_thread(probe_media, output_path)
            if not verified_info.has_video:
                raise RuntimeError("Exported MP4 failed validation: no video stream found.")

            self.repo.update_export(
                export_id,
                status="completed",
                progress=100,
                encoder_used=used_encoder,
                file_size_bytes=output_path.stat().st_size,
                duration_sec=verified_info.duration_sec,
                stage_message=f"Exported & verified ({out_w}×{out_h}, {used_encoder})",
                error_message=None,
            )
        except Exception as exc:  # noqa: BLE001
            if str(exc) == "CANCELLED" or cancel_event.is_set():
                output_path.unlink(missing_ok=True)
                self.repo.update_export(
                    export_id,
                    status="cancelled",
                    stage_message="Export cancelled by user",
                    error_message=None,
                )
            else:
                output_path.unlink(missing_ok=True)
                self.repo.update_export(
                    export_id,
                    status="failed",
                    stage_message="Export failed",
                    error_message=str(exc),
                )
        finally:
            if work_dir.exists():
                shutil.rmtree(work_dir, ignore_errors=True)

    def _build_ffmpeg_command(
        self,
        *,
        source_media: Path,
        is_video: bool,
        duration_sec: float,
        audio_codec: str | None,
        out_w: int,
        out_h: int,
        scale_filter: str | None,
        ass_path: Path | None,
        srt_path: Path | None,
        encoder: str,
        quality_mode: str = "balanced",
        needs_complex_shaping: bool = True,
        target_lang: str,
        output_path: Path,
    ) -> list[str]:
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise MediaValidationError("ffmpeg is not installed or not on PATH.")

        cmd: list[str] = [ffmpeg, "-y", "-hide_banner", "-v", "error", "-progress", "pipe:1", "-nostats"]

        if is_video:
            cmd.extend(["-i", str(source_media)])
            video_input_idx = 0
            audio_input_idx = 0
            next_idx = 1
        else:
            # Audio-only project: render clean dark studio canvas with burned-in captions!
            cmd.extend(
                [
                    "-f",
                    "lavfi",
                    "-i",
                    f"color=c=#11161F:s={out_w}x{out_h}:d={max(1.0, duration_sec):.3f}:r=24",
                    "-i",
                    str(source_media),
                ]
            )
            video_input_idx = 0
            audio_input_idx = 1
            next_idx = 2

        srt_input_idx: int | None = None
        if srt_path is not None:
            cmd.extend(["-i", str(srt_path)])
            srt_input_idx = next_idx

        # Build video filter graph (run FFmpeg with cwd=work_dir so ass=captions.ass avoids all Windows path escaping issues)
        vf_parts: list[str] = []
        if encoder != "copy":
            if is_video and scale_filter:
                vf_parts.append(scale_filter)
            if ass_path is not None:
                shaping_arg = ":shaping=complex" if needs_complex_shaping else ""
                vf_parts.append(f"ass={ass_path.name}{shaping_arg}")
            if encoder in {"h264_qsv", "hevc_qsv", "h264_mf", "h264_nvenc", "h264_amf"}:
                vf_parts.append("format=nv12")

        cmd.extend(["-map", f"{video_input_idx}:v:0", "-map", f"{audio_input_idx}:a:0"])
        if srt_input_idx is not None:
            cmd.extend(["-map", f"{srt_input_idx}:0"])

        if vf_parts:
            cmd.extend(["-vf", ",".join(vf_parts)])

        q = quality_mode if quality_mode in {"fast", "balanced", "best"} else "balanced"
        if encoder == "copy":
            cmd.extend(["-c:v", "copy"])
        elif encoder == "h264_qsv":
            preset = "veryfast" if q == "fast" else ("medium" if q == "best" else "faster")
            gq = "24" if q == "fast" else ("17" if q == "best" else "20")
            cmd.extend(["-c:v", "h264_qsv", "-preset", preset, "-global_quality", gq, "-look_ahead", "0", "-pix_fmt", "nv12"])
        elif encoder == "hevc_qsv":
            preset = "veryfast" if q == "fast" else ("medium" if q == "best" else "faster")
            gq = "26" if q == "fast" else ("19" if q == "best" else "22")
            cmd.extend(["-c:v", "hevc_qsv", "-preset", preset, "-global_quality", gq, "-look_ahead", "0", "-tag:v", "hvc1", "-pix_fmt", "nv12"])
        elif encoder == "h264_nvenc":
            preset = "p2" if q == "fast" else ("p6" if q == "best" else "p4")
            cq = "25" if q == "fast" else ("17" if q == "best" else "21")
            cmd.extend(["-c:v", "h264_nvenc", "-preset", preset, "-cq", cq, "-pix_fmt", "nv12"])
        elif encoder == "h264_amf":
            qual = "speed" if q == "fast" else ("quality" if q == "best" else "balanced")
            cmd.extend(["-c:v", "h264_amf", "-quality", qual, "-pix_fmt", "nv12"])
        elif encoder == "h264_mf":
            qual = "72" if q == "fast" else ("92" if q == "best" else "82")
            cmd.extend(["-c:v", "h264_mf", "-rate_control", "quality", "-quality", qual, "-pix_fmt", "nv12"])
        else:
            preset = "superfast" if q == "fast" else ("medium" if q == "best" else "veryfast")
            crf = "23" if q == "fast" else ("17" if q == "best" else "20")
            cmd.extend(["-c:v", "libx264", "-preset", preset, "-crf", crf, "-pix_fmt", "yuv420p"])

        # Preserve AAC/MP3 audio cleanly when already MP4-compatible; else encode 192k AAC
        if audio_codec in {"aac", "mp3"}:
            cmd.extend(["-c:a", "copy"])
        else:
            cmd.extend(["-c:a", "aac", "-b:a", "192k"])

        if srt_input_idx is not None:
            iso3 = {"en": "eng", "ar": "ara", "ur": "urd", "fa": "fas", "bn": "ben", "tr": "tur"}.get(
                target_lang.split("-")[0], "eng"
            )
            cmd.extend(["-c:s", "mov_text", f"-metadata:s:s:0", f"language={iso3}"])

        if not is_video:
            cmd.append("-shortest")

        cmd.extend(["-movflags", "+faststart", str(output_path)])
        return cmd

    def _run_ffmpeg_with_progress(
        self,
        cmd: list[str],
        work_dir: Path,
        duration_sec: float,
        export_id: str,
        encoder_label: str,
        cancel_event: threading.Event,
    ) -> tuple[bool, str]:
        proc = subprocess.Popen(
            cmd,
            cwd=str(work_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        total_us = max(1.0, duration_sec * 1_000_000.0)
        last_pct = 10

        assert proc.stdout is not None
        while True:
            if cancel_event.is_set():
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                return False, "Cancelled"

            line = proc.stdout.readline()
            if not line:
                if proc.poll() is not None:
                    break
                time.sleep(0.05)
                continue

            if line.startswith("out_time_us="):
                raw_us = line.split("=", 1)[1].strip()
                if raw_us.isdigit():
                    pct = 10 + int(min(1.0, int(raw_us) / total_us) * 85)
                    if pct > last_pct:
                        last_pct = pct
                        self.repo.update_export(
                            export_id,
                            progress=pct,
                            stage_message=f"Rendering subtitled MP4 ({encoder_label}) — {pct}%",
                        )

        _, stderr = proc.communicate()
        if proc.returncode != 0:
            lines = [ln.strip() for ln in (stderr or "").splitlines() if ln.strip()]
            return False, lines[-1] if lines else f"FFmpeg exited with code {proc.returncode}"
        return True, ""


def open_in_os_player(path: Path) -> None:
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")
    if os.name == "nt":
        os.startfile(str(path))  # type: ignore[attr-defined]


def open_in_file_explorer(path: Path) -> None:
    if os.name == "nt":
        if path.exists():
            subprocess.Popen(["explorer", f"/select,{path}"])
        elif path.parent.exists():
            subprocess.Popen(["explorer", str(path.parent)])
