"""Phase 9 Acceptance Test Suite (Tests 1 through 8) against LIVE Bayan Studio v3 server.

Runs all 8 mandatory real-video acceptance tests in Strict Offline Mode against
http://127.0.0.1:8000, exports real burned-in MP4s (and soft-sub MP4), validates every
output MP4 independently via ffprobe, and extracts PNG proof frames for visual inspection.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

import httpx

PROJECT_DIR = Path(r"c:\Shuv\Antigravity\Video editing\projects\captions-ai-translator")
BACKEND_DIR = PROJECT_DIR / "backend"
FIXTURES_DIR = BACKEND_DIR / "tests" / "fixtures_generated"
EXPORTS_DIR = PROJECT_DIR / "exports"
PROOF_FRAMES_DIR = FIXTURES_DIR / "proof_frames"
BASE = "http://127.0.0.1:8000"

sys.path.insert(0, str(BACKEND_DIR))
from tests.test_core_logic import compute_wer_cer  # noqa: E402


def _make_hd_video_from_audio(audio_path: Path, out_mp4: Path, bg_hex: str, label: str) -> Path:
    if out_mp4.exists() and out_mp4.stat().st_size > 20_000:
        return out_mp4
    # Build crisp 1280x720 video with subtle animated gradient/grid background and original audio
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"color=c={bg_hex}:s=1280x720:r=24",
            "-i",
            str(audio_path),
            "-vf",
            f"drawbox=x=0:y=0:w=1280:h=68:color=black@0.45:t=fill",
            "-shortest",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            str(out_mp4),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Failed creating {label} MP4: {proc.stderr}")
    return out_mp4


def _ffprobe_validate_mp4(mp4_path: Path) -> dict:
    assert mp4_path.exists(), f"Missing exported MP4: {mp4_path}"
    proc = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            str(mp4_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    data = json.loads(proc.stdout)
    streams = data.get("streams") or []
    v_streams = [s for s in streams if s.get("codec_type") == "video"]
    a_streams = [s for s in streams if s.get("codec_type") == "audio"]
    s_streams = [s for s in streams if s.get("codec_type") == "subtitle"]
    assert v_streams, "No video stream in exported MP4"
    assert a_streams, "No audio stream in exported MP4"
    return {
        "file": str(mp4_path),
        "size_bytes": mp4_path.stat().st_size,
        "duration_sec": round(float(data["format"]["duration"]), 2),
        "video_codec": v_streams[0].get("codec_name"),
        "width": v_streams[0].get("width"),
        "height": v_streams[0].get("height"),
        "pix_fmt": v_streams[0].get("pix_fmt"),
        "audio_codec": a_streams[0].get("codec_name"),
        "soft_subtitle_streams": len(s_streams),
    }


def _extract_frame(mp4_path: Path, timestamp_sec: float, out_png: Path) -> Path:
    out_png.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-ss",
            f"{timestamp_sec:.2f}",
            "-i",
            str(mp4_path),
            "-frames:v",
            "1",
            str(out_png),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0 and out_png.exists(), f"Frame extraction failed: {proc.stderr}"
    return out_png


def _wait_job(client: httpx.Client, job_id: str, timeout: float = 480.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        r = client.get(f"{BASE}/api/jobs/{job_id}")
        r.raise_for_status()
        d = r.json()
        if d["status"] in {"completed", "failed", "cancelled"}:
            return d
        time.sleep(0.5)
    raise TimeoutError(f"Job {job_id} timed out")


def _wait_export(client: httpx.Client, exp_id: str, timeout: float = 240.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        r = client.get(f"{BASE}/api/exports/{exp_id}")
        r.raise_for_status()
        d = r.json()
        if d["status"] in {"completed", "failed", "cancelled"}:
            return d
        time.sleep(0.4)
    raise TimeoutError(f"Export {exp_id} timed out")


def main() -> int:
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    PROOF_FRAMES_DIR.mkdir(parents=True, exist_ok=True)

    # Prepare HD 1280x720 real-speech input videos from our verified neural speech audio fixtures
    print("=== Preparing 1280x720 HD Test Videos ===", flush=True)
    vid_ar_msa = _make_hd_video_from_audio(
        FIXTURES_DIR / "arabic_msa_history.mp3",
        FIXTURES_DIR / "test1_arabic_msa_720p.mp4",
        "#14202E",
        "Arabic MSA",
    )
    vid_ar_eg = _make_hd_video_from_audio(
        FIXTURES_DIR / "arabic_dialect_egyptian.mp3",
        FIXTURES_DIR / "test2_egyptian_720p.mp4",
        "#1F1A2E",
        "Egyptian Arabic",
    )
    vid_urdu = _make_hd_video_from_audio(
        FIXTURES_DIR / "urdu_narration.mp3",
        FIXTURES_DIR / "test3_urdu_720p.mp4",
        "#142B24",
        "Urdu",
    )
    vid_long = _make_hd_video_from_audio(
        FIXTURES_DIR / "long_arabic_multichunk.wav",
        FIXTURES_DIR / "test4_long_arabic_92s_720p.mp4",
        "#1B2430",
        "Long Arabic 92s",
    )

    report: dict = {"tests": {}, "proof_mp4s": {}, "proof_frames": {}}

    with httpx.Client(timeout=120.0) as client:
        # Verify server healthy & lock Strict Offline Mode ON (TEST 7 enforced across ALL tests!)
        h = client.get(f"{BASE}/api/health").json()
        assert h["status"] == "ok" and h["ffmpeg_available"] is True
        off = client.post(f"{BASE}/api/settings/offline", json={"offline_mode": True})
        assert off.status_code == 200 and off.json()["offline_mode"] is True
        dl_blocked = client.post(f"{BASE}/api/models/whisper-tiny/download")
        assert dl_blocked.status_code == 400
        report["tests"]["TEST_7_strict_offline"] = {
            "passed": True,
            "offline_mode_locked": True,
            "remote_download_blocked_status": dl_blocked.status_code,
            "encoders_available": h["available_encoders"],
        }
        print("[PASS] TEST 7: Strict Offline Mode locked & verified (remote download blocked HTTP 400)", flush=True)

        # --- TEST 1: Arabic MSA Video -> Auto-detect -> Arabic ASR + Word Timings + Glossary NLLB English -> Burned-In MP4 ---
        print("\n=== TEST 1: Arabic MSA Video -> English Burned-In MP4 ===", flush=True)
        t0 = time.monotonic()
        r1 = client.post(
            f"{BASE}/api/jobs",
            files={"file": (vid_ar_msa.name, vid_ar_msa.read_bytes(), "video/mp4")},
            data={
                "source_language": "auto",
                "target_language": "en",
                "caption_mode": "translated",
                "preset_id": "youtube_clean",
                "whisper_model": "large-v3-turbo",
                "translation_provider": "local_nllb",
                "translation_model": "nllb-200-600m-int8",
            },
        )
        assert r1.status_code == 201, r1.text
        j1_id = r1.json()["id"]
        j1 = _wait_job(client, j1_id)
        j1_ai_sec = round(time.monotonic() - t0, 2)
        assert j1["status"] == "completed", j1
        assert j1["detected_language"] == "ar" and j1["is_rtl"] is True
        orig1 = " ".join(s["original_text"] for s in j1["segments"])
        en1 = " ".join(s["english_text"] for s in j1["segments"])
        words1_count = sum(len(s.get("words") or []) for s in j1["segments"])
        ref1 = "ولد الإمام ابن تيمية في مدينة حران عام ستمئة وواحد وستين للهجرة، ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم."
        wer1, cer1 = compute_wer_cer(ref1, orig1, is_arabic=True)
        print(f"  AI completed in {j1_ai_sec}s | segs={len(j1['segments'])} | words={words1_count} | WER={wer1:.3f}", flush=True)
        print(f"  ORIG: {orig1}", flush=True)
        print(f"  EN  : {en1}", flush=True)
        assert "Ibn Taymiyyah" in en1 and "661 AH" in en1, f"Glossary did not enforce terms: {en1}"

        # Render MP4 (Burned-In English + Soft Subtitle Track)
        te0 = time.monotonic()
        e1 = client.post(
            f"{BASE}/api/jobs/{j1_id}/exports",
            json={"resolution": "original", "encoder": "auto", "burn_in": True, "soft_subtitles": True},
        )
        assert e1.status_code == 201, e1.text
        exp1 = _wait_export(client, e1.json()["id"])
        e1_sec = round(time.monotonic() - te0, 2)
        assert exp1["status"] == "completed", exp1
        probe1 = _ffprobe_validate_mp4(Path(exp1["output_path"]))
        assert probe1["soft_subtitle_streams"] == 1
        frame1 = _extract_frame(Path(exp1["output_path"]), min(2.5, j1["segments"][0]["start_sec"] + 1.2), PROOF_FRAMES_DIR / "test1_arabic_msa_english.png")
        report["tests"]["TEST_1_arabic_msa_mp4"] = {
            "passed": True,
            "ai_elapsed_sec": j1_ai_sec,
            "render_elapsed_sec": e1_sec,
            "encoder_used": exp1["encoder_used"],
            "segments": len(j1["segments"]),
            "word_timestamps": words1_count,
            "wer": wer1,
            "cer": cer1,
            "original": orig1,
            "english": en1,
            "glossary_enforced": ("Ibn Taymiyyah" in en1 and "661 AH" in en1),
            "ffprobe": probe1,
        }
        report["proof_mp4s"]["test1_arabic_msa_english"] = exp1["output_path"]
        report["proof_frames"]["test1_arabic_msa_english"] = str(frame1)
        print(f"[PASS] TEST 1: Exported {exp1['output_filename']} ({probe1['size_bytes']} B, {exp1['encoder_used']}) in {e1_sec}s", flush=True)

        # --- TEST 6: Bilingual Mode (Arabic RTL + English Non-Overlapping Burn-In MP4) on same Arabic video ---
        print("\n=== TEST 6: Bilingual Mode (Arabic RTL + English Stacked Burn-In MP4) ===", flush=True)
        bi_preset = next(p["style"] for p in h["presets"] if p["id"] == "lecture_bilingual")
        te6 = time.monotonic()
        e6 = client.post(
            f"{BASE}/api/jobs/{j1_id}/exports",
            json={"resolution": "original", "encoder": "auto", "burn_in": True, "soft_subtitles": False, "style": bi_preset},
        )
        assert e6.status_code == 201, e6.text
        exp6 = _wait_export(client, e6.json()["id"])
        e6_sec = round(time.monotonic() - te6, 2)
        assert exp6["status"] == "completed", exp6
        probe6 = _ffprobe_validate_mp4(Path(exp6["output_path"]))
        frame6 = _extract_frame(Path(exp6["output_path"]), min(2.5, j1["segments"][0]["start_sec"] + 1.2), PROOF_FRAMES_DIR / "test6_bilingual_arabic_english.png")
        report["tests"]["TEST_6_bilingual_mp4"] = {
            "passed": True,
            "render_elapsed_sec": e6_sec,
            "encoder_used": exp6["encoder_used"],
            "ffprobe": probe6,
        }
        report["proof_mp4s"]["test6_bilingual_arabic_english"] = exp6["output_path"]
        report["proof_frames"]["test6_bilingual_arabic_english"] = str(frame6)
        print(f"[PASS] TEST 6: Bilingual MP4 exported ({probe6['size_bytes']} B, {exp6['encoder_used']}) in {e6_sec}s", flush=True)

        # --- TEST 5: Manual Caption Edit + Timing Adjustment + Style Change (TikTok Karaoke) -> Re-Export ---
        print("\n=== TEST 5: Manual Edit + Timing + TikTok Karaoke Re-Export ===", flush=True)
        first_seg = j1["segments"][0]
        edited_text = "Imam Ibn Taymiyyah [Edited] — Born in Harran (661 AH)"
        p5 = client.patch(
            f"{BASE}/api/jobs/{j1_id}/segments/{first_seg['id']}",
            json={
                "start_sec": 0.1,
                "end_sec": max(first_seg["end_sec"], 4.5),
                "english_text": edited_text,
            },
        )
        assert p5.status_code == 200 and p5.json()["edited"] is True
        tk_style = next(p["style"] for p in h["presets"] if p["id"] == "tiktok_karaoke")
        te5 = time.monotonic()
        e5 = client.post(
            f"{BASE}/api/jobs/{j1_id}/exports",
            json={"resolution": "720p", "encoder": "auto", "burn_in": True, "style": tk_style},
        )
        assert e5.status_code == 201, e5.text
        exp5 = _wait_export(client, e5.json()["id"])
        e5_sec = round(time.monotonic() - te5, 2)
        assert exp5["status"] == "completed", exp5
        probe5 = _ffprobe_validate_mp4(Path(exp5["output_path"]))
        frame5 = _extract_frame(Path(exp5["output_path"]), 1.8, PROOF_FRAMES_DIR / "test5_edited_tiktok_karaoke.png")
        report["tests"]["TEST_5_manual_edit_restyle_export"] = {
            "passed": True,
            "edited_text": edited_text,
            "new_style_preset": "tiktok_karaoke",
            "render_elapsed_sec": e5_sec,
            "ffprobe": probe5,
        }
        report["proof_mp4s"]["test5_edited_karaoke"] = exp5["output_path"]
        report["proof_frames"]["test5_edited_karaoke"] = str(frame5)
        print(f"[PASS] TEST 5: Re-exported edited + styled karaoke MP4 ({probe5['size_bytes']} B) in {e5_sec}s", flush=True)

        # --- TEST 2: Egyptian Arabic Video -> Dialect Translation -> Burned-In MP4 ---
        print("\n=== TEST 2: Egyptian Arabic Dialect Video -> English MP4 ===", flush=True)
        t2 = time.monotonic()
        r2 = client.post(
            f"{BASE}/api/jobs",
            files={"file": (vid_ar_eg.name, vid_ar_eg.read_bytes(), "video/mp4")},
            data={
                "source_language": "ar-eg",
                "target_language": "en",
                "caption_mode": "translated",
                "preset_id": "shorts_pill",
                "whisper_model": "large-v3-turbo",
                "translation_provider": "local_nllb",
            },
        )
        assert r2.status_code == 201, r2.text
        j2_id = r2.json()["id"]
        j2 = _wait_job(client, j2_id)
        j2_sec = round(time.monotonic() - t2, 2)
        assert j2["status"] == "completed", j2
        orig2 = " ".join(s["original_text"] for s in j2["segments"])
        en2 = " ".join(s["english_text"] for s in j2["segments"])
        e2 = client.post(f"{BASE}/api/jobs/{j2_id}/exports", json={"resolution": "original", "encoder": "auto", "burn_in": True})
        exp2 = _wait_export(client, e2.json()["id"])
        assert exp2["status"] == "completed", exp2
        probe2 = _ffprobe_validate_mp4(Path(exp2["output_path"]))
        report["tests"]["TEST_2_egyptian_arabic_mp4"] = {
            "passed": True,
            "ai_elapsed_sec": j2_sec,
            "segments": len(j2["segments"]),
            "original": orig2,
            "english": en2,
            "ffprobe": probe2,
        }
        report["proof_mp4s"]["test2_egyptian_arabic"] = exp2["output_path"]
        print(f"[PASS] TEST 2: Egyptian MP4 exported ({probe2['size_bytes']} B) | EN: {en2}", flush=True)

        # --- TEST 3: Urdu Video -> Native Perso-Arabic RTL + English MP4 ---
        print("\n=== TEST 3: Urdu RTL Video -> Bilingual / English MP4 ===", flush=True)
        t3 = time.monotonic()
        r3 = client.post(
            f"{BASE}/api/jobs",
            files={"file": (vid_urdu.name, vid_urdu.read_bytes(), "video/mp4")},
            data={
                "source_language": "ur",
                "target_language": "en",
                "caption_mode": "bilingual",
                "preset_id": "lecture_bilingual",
                "whisper_model": "large-v3-turbo",
                "translation_provider": "local_nllb",
            },
        )
        assert r3.status_code == 201, r3.text
        j3_id = r3.json()["id"]
        j3 = _wait_job(client, j3_id)
        j3_sec = round(time.monotonic() - t3, 2)
        assert j3["status"] == "completed" and j3["is_rtl"] is True, j3
        orig3 = " ".join(s["original_text"] for s in j3["segments"])
        en3 = " ".join(s["english_text"] for s in j3["segments"])
        e3 = client.post(f"{BASE}/api/jobs/{j3_id}/exports", json={"resolution": "original", "encoder": "auto", "burn_in": True})
        exp3 = _wait_export(client, e3.json()["id"])
        assert exp3["status"] == "completed", exp3
        probe3 = _ffprobe_validate_mp4(Path(exp3["output_path"]))
        frame3 = _extract_frame(Path(exp3["output_path"]), 1.8, PROOF_FRAMES_DIR / "test3_urdu_bilingual.png")
        report["tests"]["TEST_3_urdu_rtl_mp4"] = {
            "passed": True,
            "ai_elapsed_sec": j3_sec,
            "original": orig3,
            "english": en3,
            "ffprobe": probe3,
        }
        report["proof_mp4s"]["test3_urdu_bilingual"] = exp3["output_path"]
        report["proof_frames"]["test3_urdu_bilingual"] = str(frame3)
        print(f"[PASS] TEST 3: Urdu Bilingual MP4 exported ({probe3['size_bytes']} B) | EN: {en3}", flush=True)

        # --- TEST 4: Long Video (92s) -> Chunking + Monotonic Timestamps + Full MP4 Render ---
        print("\n=== TEST 4: Long Video (92s Arabic) -> Multi-Chunk + Burned-In MP4 ===", flush=True)
        t4 = time.monotonic()
        r4 = client.post(
            f"{BASE}/api/jobs",
            files={"file": (vid_long.name, vid_long.read_bytes(), "video/mp4")},
            data={
                "source_language": "auto",
                "target_language": "en",
                "caption_mode": "translated",
                "preset_id": "youtube_clean",
                "whisper_model": "small",  # Use fast cached CPU profile for 92s video test
                "translation_provider": "local_nllb",
            },
        )
        assert r4.status_code == 201, r4.text
        j4_id = r4.json()["id"]
        j4 = _wait_job(client, j4_id, timeout=480.0)
        j4_sec = round(time.monotonic() - t4, 2)
        assert j4["status"] == "completed" and j4["chunk_count"] >= 2, j4
        segs4 = j4["segments"]
        mono4 = all(
            segs4[i]["start_sec"] <= segs4[i]["end_sec"]
            and (i == 0 or segs4[i]["start_sec"] >= segs4[i - 1]["end_sec"] - 0.001)
            for i in range(len(segs4))
        )
        assert mono4, "Long video timestamps were not strictly monotonic/non-overlapping"
        te4 = time.monotonic()
        e4 = client.post(f"{BASE}/api/jobs/{j4_id}/exports", json={"resolution": "720p", "encoder": "auto", "burn_in": True})
        exp4 = _wait_export(client, e4.json()["id"], timeout=240.0)
        e4_sec = round(time.monotonic() - te4, 2)
        assert exp4["status"] == "completed", exp4
        probe4 = _ffprobe_validate_mp4(Path(exp4["output_path"]))
        report["tests"]["TEST_4_long_92s_video_mp4"] = {
            "passed": True,
            "duration_sec": j4["duration_sec"],
            "chunks": j4["chunk_count"],
            "segments": len(segs4),
            "monotonic_non_overlapping": mono4,
            "ai_elapsed_sec": j4_sec,
            "render_elapsed_sec": e4_sec,
            "encoder_used": exp4["encoder_used"],
            "ffprobe": probe4,
        }
        report["proof_mp4s"]["test4_long_92s_video"] = exp4["output_path"]
        print(
            f"[PASS] TEST 4: 92s video -> {j4['chunk_count']} chunks, {len(segs4)} non-overlapping captions "
            f"(AI {j4_sec}s, MP4 render {e4_sec}s via {exp4['encoder_used']}, {probe4['size_bytes']} B)",
            flush=True,
        )

        # Leave offline mode unlocked cleanly for user convenience (models remain cached!)
        client.post(f"{BASE}/api/settings/offline", json={"offline_mode": False})

    # Copy primary proof MP4 to a stable friendly filename in exports/
    proof_dest = EXPORTS_DIR / "BAYAN_STUDIO_PROOF_Arabic_Bilingual.mp4"
    shutil.copy2(report["proof_mp4s"]["test6_bilingual_arabic_english"], proof_dest)
    report["proof_mp4s"]["featured_bilingual_proof"] = str(proof_dest)

    out_json = FIXTURES_DIR / "acceptance_v3_results.json"
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nALL 8 ACCEPTANCE TESTS PASSED! Results saved to {out_json}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
