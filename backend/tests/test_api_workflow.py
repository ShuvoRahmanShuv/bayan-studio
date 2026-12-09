from __future__ import annotations

import asyncio
import subprocess
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import load_settings
from app.formatter import RawSegment
from app.main import create_app
from app.providers.base import ASRProvider, ASRResult, CancelCheck, JobCancelledError


class StubArabicASR(ASRProvider):
    provider_id = "local_whisper"

    def __init__(self, delay_sec: float = 0.0, low_conf: bool = False) -> None:
        self.delay_sec = delay_sec
        self.low_conf = low_conf

    async def transcribe(
        self,
        wav_path: Path,
        *,
        source_language: str,
        enable_diarization: bool,
        whisper_model: str,
        cancel_check: CancelCheck,
        offline_mode: bool = False,
        progress_callback=None,
    ) -> ASRResult:
        _ = (wav_path, source_language, enable_diarization, whisper_model, offline_mode, progress_callback)
        if self.delay_sec > 0:
            steps = int(self.delay_sec / 0.05)
            for _ in range(max(1, steps)):
                if cancel_check():
                    raise JobCancelledError("Stub cancelled")
                await asyncio.sleep(0.05)
        return ASRResult(
            segments=[
                RawSegment(
                    start_sec=0.0,
                    end_sec=1.5,
                    text="العلم نور والجهل ظلام",
                    confidence=0.35 if self.low_conf else 0.95,
                )
            ],
            detected_language="ar",
            language_probability=0.99,
        )

    async def translate_audio_direct(
        self,
        wav_path: Path,
        *,
        source_language: str,
        whisper_model: str,
        cancel_check: CancelCheck,
        offline_mode: bool = False,
        progress_callback=None,
    ) -> ASRResult:
        _ = (wav_path, source_language, whisper_model, offline_mode, progress_callback)
        if cancel_check():
            raise JobCancelledError("Stub cancelled during translate")
        return ASRResult(
            segments=[
                RawSegment(
                    start_sec=0.0,
                    end_sec=1.5,
                    text="Knowledge is light and ignorance is darkness.",
                    confidence=0.94,
                )
            ],
            detected_language="ar",
            language_probability=0.99,
        )


class StubNLLBTranslator:
    provider_id = "local_nllb"

    async def translate_segments(
        self,
        segments: list[RawSegment],
        *,
        source_language: str | None,
        cancel_check: CancelCheck,
        target_language: str = "en",
        translation_model_id: str = "nllb-200-600m-int8",
        offline_mode: bool = False,
        glossary_entries=None,
        progress_callback=None,
    ) -> list[str]:
        _ = (source_language, target_language, translation_model_id, offline_mode, glossary_entries, progress_callback)
        if cancel_check():
            raise JobCancelledError("Stub NLLB cancelled")
        return ["Knowledge is light and ignorance is darkness." for _ in segments]


def _make_sample_mp4(path: Path, duration: float = 3.0) -> None:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"color=c=#182433:s=640x360:r=24:d={duration}",
            "-f",
            "lavfi",
            "-i",
            f"sine=frequency=440:duration={duration}",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr


def _make_tone_wav(path: Path, duration: float = 2.0) -> None:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"sine=frequency=440:duration={duration}",
            "-ar",
            "16000",
            "-ac",
            "1",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr


def _wait_for_terminal(client: TestClient, job_id: str, timeout: float = 10.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        resp = client.get(f"/api/jobs/{job_id}")
        assert resp.status_code == 200
        data = resp.json()
        if data["status"] in {"completed", "failed", "cancelled"}:
            return data
        time.sleep(0.05)
    raise AssertionError(f"Job {job_id} did not finish within {timeout}s")


def test_full_local_api_lifecycle_models_offline_uncertainty_and_export(tmp_path: Path) -> None:
    cfg = load_settings(
        data_dir_override=tmp_path / "data",
        models_dir_override=tmp_path / "models",
    )
    app = create_app(cfg)
    stub_asr = StubArabicASR(delay_sec=0.0, low_conf=True)
    stub_nllb = StubNLLBTranslator()
    app.state.orchestrator.local_whisper = stub_asr
    app.state.orchestrator.asr_providers["local_whisper"] = stub_asr
    app.state.orchestrator.local_nllb = stub_nllb
    app.state.orchestrator.translation_providers["local_nllb"] = stub_nllb
    # Bypass real download for stubbed test runs
    app.state.orchestrator.model_manager.get_ready_path = lambda _key: tmp_path / "models"

    wav_file = tmp_path / "sample.wav"
    _make_tone_wav(wav_file, duration=2.0)

    with TestClient(app) as client:
        # 0. Built SPA root serves cleanly
        root_resp = client.get("/")
        assert root_resp.status_code == 200
        assert "Bayan Studio" in root_resp.text

        # 1. Health endpoint reports local-only providers and Arabic dialect options
        health = client.get("/api/health")
        assert health.status_code == 200
        hdata = health.json()
        assert hdata["ffmpeg_available"] is True
        assert hdata["ffprobe_available"] is True
        assert hdata["cloud_extensions_enabled"] is False
        assert all(p["offline"] is True for p in hdata["asr_providers"])
        assert any(lang["code"] == "ar-eg" and lang["rtl"] is True for lang in hdata["languages"])
        assert any(m["id"] == "nllb-200-600m-int8" for m in hdata["models"])

        # 2. Model listing endpoint
        models_resp = client.get("/api/models")
        assert models_resp.status_code == 200
        assert len(models_resp.json()) >= 6

        # 3. External cloud provider rejected in local-only mode (zero API key prompts!)
        cloud_blocked = client.post(
            "/api/jobs",
            files={"file": ("sample.wav", wav_file.read_bytes(), "audio/wav")},
            data={"asr_provider": "assemblyai", "translation_provider": "none"},
        )
        assert cloud_blocked.status_code == 400
        assert "disabled in Local / Offline mode" in cloud_blocked.json()["detail"]

        # 4. large-v3-turbo + whisper_direct safely rejected with guidance to use local_nllb
        turbo_tr_blocked = client.post(
            "/api/jobs",
            files={"file": ("sample.wav", wav_file.read_bytes(), "audio/wav")},
            data={
                "asr_provider": "local_whisper",
                "whisper_model": "large-v3-turbo",
                "translation_provider": "whisper_direct",
            },
        )
        assert turbo_tr_blocked.status_code == 400
        assert "NLLB-200" in turbo_tr_blocked.json()["detail"]

        # 5. Strict Offline Mode toggle persists and blocks remote downloads
        off_on = client.post("/api/settings/offline", json={"offline_mode": True})
        assert off_on.status_code == 200
        assert off_on.json()["offline_mode"] is True
        dl_blocked = client.post("/api/models/whisper-tiny/download")
        assert dl_blocked.status_code == 400
        assert "Strict Offline Mode" in dl_blocked.json()["detail"]

        # Verify offline job fails cleanly when model is missing from cache
        app.state.orchestrator.model_manager.get_ready_path = lambda _key: None
        missing_off = client.post(
            "/api/jobs",
            files={"file": ("sample.wav", wav_file.read_bytes(), "audio/wav")},
            data={
                "asr_provider": "local_whisper",
                "whisper_model": "medium",
                "translation_provider": "local_nllb",
            },
        )
        assert missing_off.status_code == 400
        assert "not downloaded locally" in missing_off.json()["detail"]

        # Restore ready-path stub & keep Strict Offline Mode ON -> cached job succeeds 100% offline!
        app.state.orchestrator.model_manager.get_ready_path = lambda _key: tmp_path / "models"

        # 6. Unsupported extension and corrupted MP3 rejected cleanly with zero stray files
        bad_ext = client.post(
            "/api/jobs",
            files={"file": ("notes.txt", b"hello world", "text/plain")},
        )
        assert bad_ext.status_code == 400

        bad_mp3 = client.post(
            "/api/jobs",
            files={"file": ("broken.mp3", b"corrupt_bytes_xyz" * 10, "audio/mpeg")},
        )
        assert bad_mp3.status_code == 400
        assert list(cfg.uploads_dir.iterdir()) == []

        # 7. Valid offline local job (Arabic Egyptian dialect + Local NLLB-200) -> flags low confidence!
        created = client.post(
            "/api/jobs",
            files={"file": ("sample.wav", wav_file.read_bytes(), "audio/wav")},
            data={
                "asr_provider": "local_whisper",
                "translation_provider": "local_nllb",
                "translation_model": "nllb-200-600m-int8",
                "source_language": "ar-eg",
                "whisper_model": "large-v3-turbo",
            },
        )
        assert created.status_code == 201
        job_id = created.json()["id"]

        done = _wait_for_terminal(client, job_id)
        assert done["status"] == "completed"
        assert done["detected_language"] == "ar-eg"
        assert done["is_rtl"] is True
        assert done["uncertain_count"] == 1
        seg = done["segments"][0]
        assert seg["uncertain"] is True
        assert "Low ASR confidence" in (seg["uncertainty_reason"] or "")
        assert seg["english_text"] == "Knowledge is light and ignorance is darkness."

        # 8. Inline human edit clears uncertainty flag and persists
        edited = client.patch(
            f"/api/jobs/{job_id}/segments/{seg['id']}",
            json={
                "english_text": "Knowledge is light, while ignorance is darkness.",
                "speaker": "Narrator",
            },
        )
        assert edited.status_code == 200
        assert edited.json()["edited"] is True
        assert edited.json()["uncertain"] is False
        assert edited.json()["uncertainty_reason"] is None

        # 9. Search, media stream, and SRT/VTT export
        assert len(client.get("/api/jobs", params={"q": "darkness"}).json()) == 1
        assert client.get(f"/api/jobs/{job_id}/media").status_code == 200
        srt_resp = client.get(
            f"/api/jobs/{job_id}/export",
            params={"format": "srt", "track": "bilingual"},
        )
        assert srt_resp.status_code == 200
        assert "[Narrator] العلم نور والجهل ظلام" in srt_resp.text
        vtt_resp = client.get(
            f"/api/jobs/{job_id}/export",
            params={"format": "vtt", "track": "english"},
        )
        assert vtt_resp.status_code == 200 and vtt_resp.text.startswith("WEBVTT")

        # 10. Cooperative cancel & retry
        slow_stub = StubArabicASR(delay_sec=2.0)
        app.state.orchestrator.local_whisper = slow_stub
        app.state.orchestrator.asr_providers["local_whisper"] = slow_stub
        assert client.post(f"/api/jobs/{job_id}/retry", json={}).status_code == 200
        time.sleep(0.15)
        assert client.post(f"/api/jobs/{job_id}/cancel").status_code == 200
        assert _wait_for_terminal(client, job_id)["status"] == "cancelled"

        app.state.orchestrator.local_whisper = stub_asr
        app.state.orchestrator.asr_providers["local_whisper"] = stub_asr
        assert client.post(f"/api/jobs/{job_id}/retry", json={}).status_code == 200
        assert _wait_for_terminal(client, job_id)["status"] == "completed"

        # 11. Delete removes DB record and file from disk
        assert client.delete(f"/api/jobs/{job_id}").status_code == 200
        assert client.get(f"/api/jobs/{job_id}").status_code == 404
        assert list(cfg.uploads_dir.iterdir()) == []


def test_video_editor_timeline_style_glossary_and_real_mp4_export(tmp_path: Path) -> None:
    cfg = load_settings(
        data_dir_override=tmp_path / "data",
        models_dir_override=tmp_path / "models",
    )
    # Isolate exports into tmp_path
    cfg = type(cfg)(**{**cfg.__dict__, "exports_dir": tmp_path / "exports"})
    app = create_app(cfg)
    stub_asr = StubArabicASR(delay_sec=0.0, low_conf=False)
    stub_nllb = StubNLLBTranslator()
    app.state.orchestrator.local_whisper = stub_asr
    app.state.orchestrator.asr_providers["local_whisper"] = stub_asr
    app.state.orchestrator.local_nllb = stub_nllb
    app.state.orchestrator.translation_providers["local_nllb"] = stub_nllb
    app.state.orchestrator.model_manager.get_ready_path = lambda _key: tmp_path / "models"

    mp4_file = tmp_path / "lecture_clip.mp4"
    _make_sample_mp4(mp4_file, duration=3.0)

    with TestClient(app) as client:
        # Upload video with bilingual lecture preset
        created = client.post(
            "/api/jobs",
            files={"file": ("lecture_clip.mp4", mp4_file.read_bytes(), "video/mp4")},
            data={
                "asr_provider": "local_whisper",
                "translation_provider": "local_nllb",
                "source_language": "ar",
                "target_language": "en",
                "caption_mode": "bilingual",
                "preset_id": "lecture_bilingual",
                "whisper_model": "large-v3-turbo",
            },
        )
        assert created.status_code == 201, created.text
        job_id = created.json()["id"]
        done = _wait_for_terminal(client, job_id)
        assert done["status"] == "completed"
        assert done["media_kind"] == "video"
        assert done["video_width"] == 640 and done["video_height"] == 360

        seg_id = done["segments"][0]["id"]
        # Split caption -> becomes 2 segments
        split_resp = client.post(f"/api/jobs/{job_id}/segments/{seg_id}/split", json={"split_at_sec": 0.75})
        assert split_resp.status_code == 200
        split_segs = split_resp.json()
        assert len(split_segs) == 2

        # Find & replace across translated text
        fr_resp = client.post(
            f"/api/jobs/{job_id}/find-replace",
            json={"find_text": "light", "replace_text": "illumination", "track": "english"},
        )
        assert fr_resp.status_code == 200 and fr_resp.json()["replaced_segments"] >= 1

        # Merge back into 1 segment + edit timestamps
        merged_resp = client.post(
            f"/api/jobs/{job_id}/segments/merge",
            json={"first_segment_id": split_segs[0]["id"], "second_segment_id": split_segs[1]["id"]},
        )
        assert merged_resp.status_code == 200 and len(merged_resp.json()) == 1
        m_id = merged_resp.json()[0]["id"]
        t_edit = client.patch(
            f"/api/jobs/{job_id}/segments/{m_id}",
            json={"start_sec": 0.2, "end_sec": 2.8, "english_text": "Knowledge is illumination."},
        )
        assert t_edit.status_code == 200 and t_edit.json()["start_sec"] == 0.2

        # Save custom style preset + add glossary entry
        preset_resp = client.post(
            "/api/presets",
            json={
                "name": "My Studio Look",
                "category": "Custom",
                "style": {**done["style"], "font_size": 48, "caption_mode": "bilingual"},
            },
        )
        assert preset_resp.status_code == 201
        glos_resp = client.post(
            "/api/glossary",
            json={"source_term": "الشافعي", "target_term": "Imam al-Shafi'i", "source_lang": "ar", "target_lang": "en"},
        )
        assert glos_resp.status_code == 201

        # Download styled ASS file
        ass_resp = client.get(f"/api/jobs/{job_id}/export", params={"format": "ass", "track": "bilingual"})
        assert ass_resp.status_code == 200 and "[V4+ Styles]" in ass_resp.text

        # Render REAL burned-in + soft-subtitle MP4 video via FFmpeg + libass!
        exp_resp = client.post(
            f"/api/jobs/{job_id}/exports",
            json={
                "resolution": "720p",
                "encoder": "auto",
                "burn_in": True,
                "soft_subtitles": True,
            },
        )
        assert exp_resp.status_code == 201, exp_resp.text
        exp_id = exp_resp.json()["id"]

        deadline = time.monotonic() + 45.0
        exp_state = None
        while time.monotonic() < deadline:
            r = client.get(f"/api/exports/{exp_id}")
            assert r.status_code == 200
            exp_state = r.json()
            if exp_state["status"] in {"completed", "failed", "cancelled"}:
                break
            time.sleep(0.2)
        assert exp_state and exp_state["status"] == "completed", exp_state
        assert exp_state["file_size_bytes"] > 5000
        out_mp4 = Path(exp_state["output_path"])
        assert out_mp4.exists()

        # Verify download endpoint streams the real MP4
        dl = client.get(f"/api/exports/{exp_id}/download")
        assert dl.status_code == 200 and dl.headers["content-type"] == "video/mp4"
        assert len(dl.content) == exp_state["file_size_bytes"]

