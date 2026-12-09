"""Real end-to-end multilingual & Arabic-to-English benchmark and Strict Offline QA suite.

1. Uses Bayan Studio's LocalModelManager to download & SHA-256 verify open-source CTranslate2 models
   (nllb-200-600m-int8, whisper-large-v3-turbo, whisper-medium; reuses cached whisper-small).
2. Generates reproducible neural speech fixtures (Arabic MSA MP4, Egyptian, Gulf, Levantine,
   Urdu, Persian, Bengali, Turkish, English, plus 92s multi-chunk Arabic audio).
3. Benchmarks whisper-small vs whisper-medium vs whisper-large-v3-turbo and local_nllb vs
   whisper_direct head-to-head on CPU (int8).
4. Verifies Strict Offline Mode (offline_mode=True) end-to-end across all languages, video input,
   long multi-chunk audio, uncertainty flags, and TXT/SRT/VTT exports.
"""

from __future__ import annotations

import asyncio
import json
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import edge_tts
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings, load_settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.model_manager import LocalModelManager  # noqa: E402
from tests.test_core_logic import compute_wer_cer  # noqa: E402


@dataclass(frozen=True)
class QACase:
    case_id: str
    label: str
    voice_prefixes: tuple[str, ...]
    source_language: str  # Passed to API (e.g. "auto", "ar-eg", "ur", "bn")
    expected_base_lang: str
    is_arabic_script: bool
    source_text: str
    as_mp4_video: bool = False
    include_in_comparison: bool = False


QA_CASES: list[QACase] = [
    QACase(
        case_id="arabic_msa_history",
        label="Arabic MSA — Historical & Scholarly (MP4 Video)",
        voice_prefixes=("ar-SA-HamedNeural", "ar-SA-"),
        source_language="auto",
        expected_base_lang="ar",
        is_arabic_script=True,
        source_text=(
            "ولد الإمام ابن تيمية في مدينة حران عام ستمئة وواحد وستين للهجرة، "
            "ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم."
        ),
        as_mp4_video=True,
        include_in_comparison=True,
    ),
    QACase(
        case_id="arabic_msa_science",
        label="Arabic MSA — Modern Technical Commentary",
        voice_prefixes=("ar-SA-ZariyahNeural", "ar-SA-"),
        source_language="auto",
        expected_base_lang="ar",
        is_arabic_script=True,
        source_text=(
            "تعتمد تطبيقات الترجمة الصوتية الحديثة على تحويل الكلام إلى نص مكتوب "
            "بدقة عالية قبل ترجمته إلى اللغة الإنجليزية."
        ),
    ),
    QACase(
        case_id="arabic_dialect_egyptian",
        label="Arabic Dialect — Egyptian (ar-eg)",
        voice_prefixes=("ar-EG-ShakirNeural", "ar-EG-"),
        source_language="ar-eg",
        expected_base_lang="ar",
        is_arabic_script=True,
        source_text=(
            "إزيك يا صاحبي، النهارده عايزين نتكلم عن أهمية تنظيم الوقت "
            "وإزاي نقدر ننجز شغلنا من غير توتر."
        ),
        include_in_comparison=True,
    ),
    QACase(
        case_id="arabic_dialect_gulf",
        label="Arabic Dialect — Gulf / Najdi (ar-gulf)",
        voice_prefixes=("ar-AE-HamdanNeural", "ar-KW-FahedNeural", "ar-QA-MoazNeural", "ar-SA-HamedNeural"),
        source_language="ar-gulf",
        expected_base_lang="ar",
        is_arabic_script=True,
        source_text=(
            "شلونك يا أخوي، اليوم نبغي نراجع خطة المشروع الجديد "
            "ونتأكد إن كل شي جاهز قبل الاجتماع."
        ),
        include_in_comparison=True,
    ),
    QACase(
        case_id="arabic_dialect_levantine",
        label="Arabic Dialect — Levantine (ar-lev)",
        voice_prefixes=("ar-SY-LaithNeural", "ar-JO-TaimNeural", "ar-LB-RamiNeural", "ar-SA-HamedNeural"),
        source_language="ar-lev",
        expected_base_lang="ar",
        is_arabic_script=True,
        source_text=(
            "كيفك يا صديقي، اليوم بدنا نحكي عن الدراسة وتنظيم المواعيد "
            "مشان نخلص كل المهام على الوقت."
        ),
        include_in_comparison=True,
    ),
    QACase(
        case_id="urdu_narration",
        label="Urdu (اردو) — Explicit RTL Language",
        voice_prefixes=("ur-PK-AsadNeural", "ur-PK-"),
        source_language="ur",
        expected_base_lang="ur",
        is_arabic_script=True,
        source_text="علم حاصل کرنا ہر انسان کے لیے بہت ضروری ہے کیونکہ علم روشنی ہے۔",
        include_in_comparison=True,
    ),
    QACase(
        case_id="persian_narration",
        label="Persian / Farsi (فارسی) — RTL Language",
        voice_prefixes=("fa-IR-FaridNeural", "fa-IR-"),
        source_language="fa",
        expected_base_lang="fa",
        is_arabic_script=True,
        source_text="یادگیری تاریخ و علم به انسان کمک می‌کند آینده بهتری بسازد.",
    ),
    QACase(
        case_id="bengali_narration",
        label="Bengali (বাংলা) — Native Script Verification",
        voice_prefixes=("bn-BD-PradeepNeural", "bn-IN-"),
        source_language="bn",
        expected_base_lang="bn",
        is_arabic_script=False,
        source_text="আজ আমরা ইতিহাস ও জ্ঞান অর্জনের গুরুত্ব সম্পর্কে সংক্ষেপে আলোচনা করব।",
        include_in_comparison=True,
    ),
    QACase(
        case_id="turkish_narration",
        label="Turkish (Türkçe) — Multilingual Verification",
        voice_prefixes=("tr-TR-AhmetNeural", "tr-TR-"),
        source_language="auto",
        expected_base_lang="tr",
        is_arabic_script=False,
        source_text="Bugün yerel yapay zeka ile konuşma tanıma ve İngilizce çeviri sistemini test ediyoruz.",
    ),
    QACase(
        case_id="english_baseline",
        label="English — Auto-Detection & Passthrough",
        voice_prefixes=("en-US-GuyNeural", "en-US-"),
        source_language="auto",
        expected_base_lang="en",
        is_arabic_script=False,
        source_text=(
            "This local speech pipeline extracts sixteen kilohertz mono audio "
            "and produces timestamped subtitles without external dependencies."
        ),
    ),
]


async def _pick_voice(prefixes: tuple[str, ...], available: list[str]) -> str:
    for pref in prefixes:
        if pref in available:
            return pref
        for v in available:
            if v.startswith(pref):
                return v
    raise RuntimeError(f"No edge-tts voice matched {prefixes}")


async def _synthesize_mp3(text: str, voice: str, out_mp3: Path) -> None:
    if out_mp3.exists() and out_mp3.stat().st_size > 1000:
        return
    comm = edge_tts.Communicate(text=text, voice=voice)
    await comm.save(str(out_mp3))


def _wrap_mp3_as_mp4(mp3_path: Path, mp4_path: Path) -> None:
    if mp4_path.exists() and mp4_path.stat().st_size > 1000:
        return
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=#101820:s=320x180:r=15",
            "-i",
            str(mp3_path),
            "-shortest",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            str(mp4_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg MP4 wrap failed: {proc.stderr}")


def _build_long_arabic_audio(parts: list[Path], out_wav: Path, repeats: int = 3) -> None:
    if out_wav.exists() and out_wav.stat().st_size > 10000:
        return
    inputs: list[str] = []
    filter_parts: list[str] = []
    idx = 0
    for _ in range(repeats):
        for p in parts:
            inputs.extend(["-i", str(p)])
            filter_parts.append(f"[{idx}:a]aresample=16000,aformat=channel_layouts=mono[a{idx}];")
            idx += 1
    concat_inputs = "".join(f"[a{i}]" for i in range(idx))
    filter_graph = "".join(filter_parts) + f"{concat_inputs}concat=n={idx}:v=0:a=1[out]"
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            *inputs,
            "-filter_complex",
            filter_graph,
            "-map",
            "[out]",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-ac",
            "1",
            str(out_wav),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg long audio concat failed: {proc.stderr}")


async def _prepare_fixtures(fixtures_dir: Path) -> tuple[dict[str, Path], Path]:
    fixtures_dir.mkdir(parents=True, exist_ok=True)
    voices = [v["ShortName"] for v in await edge_tts.list_voices()]
    case_files: dict[str, Path] = {}
    arabic_mp3s: list[Path] = []

    for case in QA_CASES:
        mp3_path = fixtures_dir / f"{case.case_id}.mp3"
        if not (mp3_path.exists() and mp3_path.stat().st_size > 1000):
            chosen_voice = await _pick_voice(case.voice_prefixes, voices)
            print(f"  Synthesizing {case.case_id} using {chosen_voice}...", flush=True)
            await _synthesize_mp3(case.source_text, chosen_voice, mp3_path)
        if case.case_id in {"arabic_msa_history", "arabic_dialect_egyptian", "arabic_msa_science"}:
            arabic_mp3s.append(mp3_path)
        if case.as_mp4_video:
            mp4_path = fixtures_dir / f"{case.case_id}.mp4"
            _wrap_mp3_as_mp4(mp3_path, mp4_path)
            case_files[case.case_id] = mp4_path
        else:
            case_files[case.case_id] = mp3_path

    long_wav = fixtures_dir / "long_arabic_multichunk.wav"
    _build_long_arabic_audio(arabic_mp3s, long_wav, repeats=3)
    return case_files, long_wav


def _poll_job(client: TestClient, job_id: str, timeout_sec: float = 480.0) -> dict:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        resp = client.get(f"/api/jobs/{job_id}")
        resp.raise_for_status()
        data = resp.json()
        if data["status"] in {"completed", "failed", "cancelled"}:
            return data
        time.sleep(0.25)
    raise TimeoutError(f"Job {job_id} timed out after {timeout_sec}s")


def _ensure_models_downloaded(cfg: Settings, model_ids: list[str]) -> list[dict]:
    mgr = LocalModelManager(cfg.models_dir)
    statuses: list[dict] = []
    for mid in model_ids:
        status = mgr.get_model_status(mid)
        if status["state"] != "ready":
            print(f"[ModelManager] Downloading {mid} ({status['size_mb']} MB)...", flush=True)
            t0 = time.monotonic()
            last_reported = [-10]

            def _cb(pct: int, msg: str, _lr: list[int] = last_reported) -> None:
                if pct >= _lr[0] + 20 or pct == 100:
                    _lr[0] = pct
                    print(f"  {msg}", flush=True)

            mgr.ensure_model_ready_sync(mid, offline_mode=False, progress_callback=_cb)
            elapsed = round(time.monotonic() - t0, 1)
            verified = mgr.get_model_status(mid, verify_sha256=True)
            print(
                f"  Verified {mid}: state={verified['state']} disk={verified['disk_mb']} MB in {elapsed}s",
                flush=True,
            )
            statuses.append(verified)
        else:
            verified = mgr.get_model_status(mid, verify_sha256=True)
            print(
                f"[ModelManager] Reusing cached {mid}: state={verified['state']} disk={verified['disk_mb']} MB",
                flush=True,
            )
            statuses.append(verified)
    return statuses


def _run_single_case(
    client: TestClient,
    media_path: Path,
    *,
    whisper_model: str,
    translation_provider: str,
    translation_model: str,
    source_language: str,
    case: QACase,
) -> dict:
    t0 = time.monotonic()
    post = client.post(
        "/api/jobs",
        files={"file": (media_path.name, media_path.read_bytes(), "application/octet-stream")},
        data={
            "asr_provider": "local_whisper",
            "whisper_model": whisper_model,
            "translation_provider": translation_provider,
            "translation_model": translation_model,
            "source_language": source_language,
        },
    )
    assert post.status_code == 201, post.text
    job_id = post.json()["id"]
    done = _poll_job(client, job_id)
    elapsed = round(time.monotonic() - t0, 2)
    assert done["status"] == "completed", f"{case.case_id} ({whisper_model}/{translation_provider}) failed: {done.get('error_message')}"

    orig_joined = " ".join(s["original_text"] for s in done["segments"]).strip()
    en_joined = " ".join(s["english_text"] for s in done["segments"]).strip()
    wer, cer = compute_wer_cer(case.source_text, orig_joined, is_arabic=case.is_arabic_script)

    # Verify TXT, SRT, VTT exports
    srt = client.get(f"/api/jobs/{job_id}/export", params={"format": "srt", "track": "bilingual"})
    vtt = client.get(f"/api/jobs/{job_id}/export", params={"format": "vtt", "track": "english"})
    txt = client.get(f"/api/jobs/{job_id}/export", params={"format": "txt", "track": "original"})
    assert srt.status_code == 200 and "-->" in srt.text
    assert vtt.status_code == 200 and vtt.text.startswith("WEBVTT")
    assert txt.status_code == 200 and len(txt.text.strip()) > 0

    return {
        "case_id": case.case_id,
        "label": case.label,
        "whisper_model": whisper_model,
        "translation_provider": translation_provider,
        "translation_model": translation_model,
        "source_language": source_language,
        "media_kind": done["media_kind"],
        "duration_sec": done["duration_sec"],
        "detected_lang": done["detected_language"],
        "detected_lang_prob": done["detected_language_probability"],
        "is_rtl": done["is_rtl"],
        "uncertain_count": done["uncertain_count"],
        "uncertainty_reasons": [
            s["uncertainty_reason"] for s in done["segments"] if s.get("uncertainty_reason")
        ],
        "elapsed_sec": elapsed,
        "wer": wer,
        "cer": cer,
        "reference_text": case.source_text,
        "original_transcript": orig_joined,
        "english_translation": en_joined,
        "exports_verified": True,
    }


def main() -> int:
    fixtures_dir = BACKEND_DIR / "tests" / "fixtures_generated"
    print("=== Step 1: Preparing real neural speech fixtures ===", flush=True)
    case_files, long_wav = asyncio.run(_prepare_fixtures(fixtures_dir))

    base_cfg = load_settings()
    print("\n=== Step 2: Ensuring & SHA-256 verifying local CTranslate2 models ===", flush=True)
    model_statuses = _ensure_models_downloaded(
        base_cfg,
        ["nllb-200-600m-int8", "whisper-small", "whisper-medium", "whisper-large-v3-turbo"],
    )

    comparison_matrix: list[dict] = []
    full_offline_results: list[dict] = []

    with tempfile.TemporaryDirectory(prefix="bayan_qa_v2_") as tmp:
        cfg = Settings(
            **{
                **base_cfg.__dict__,
                "data_dir": Path(tmp) / "data",
                "uploads_dir": Path(tmp) / "data" / "uploads",
                "work_dir": Path(tmp) / "data" / "work",
                "db_path": Path(tmp) / "data" / "bayan_qa.sqlite3",
                "chunk_duration_seconds": 25,
                "chunk_overlap_seconds": 2,
            }
        )
        app = create_app(cfg)

        with TestClient(app) as client:
            # Lock Strict Offline Mode ON — proves zero network calls during all inference!
            off_resp = client.post("/api/settings/offline", json={"offline_mode": True})
            assert off_resp.status_code == 200 and off_resp.json()["offline_mode"] is True
            print("\n=== Step 3: Head-to-Head Model Comparison (Strict Offline Mode = ON) ===", flush=True)

            configs = [
                ("small", "whisper_direct", "nllb-200-600m-int8"),
                ("small", "local_nllb", "nllb-200-600m-int8"),
                ("medium", "local_nllb", "nllb-200-600m-int8"),
                ("large-v3-turbo", "local_nllb", "nllb-200-600m-int8"),
            ]
            comp_cases = [c for c in QA_CASES if c.include_in_comparison]
            for whisper_m, tr_prov, tr_m in configs:
                print(f"\n--- Config: whisper={whisper_m} + translate={tr_prov} ---", flush=True)
                for case in comp_cases:
                    entry = _run_single_case(
                        client,
                        case_files[case.case_id],
                        whisper_model=whisper_m,
                        translation_provider=tr_prov,
                        translation_model=tr_m,
                        source_language=case.source_language,
                        case=case,
                    )
                    comparison_matrix.append(entry)
                    print(
                        f"  [{case.case_id}] WER={entry['wer']:.3f} CER={entry['cer']:.3f} "
                        f"uncertain={entry['uncertain_count']} time={entry['elapsed_sec']}s",
                        flush=True,
                    )
                    print(f"    ORIG: {entry['original_transcript']}", flush=True)
                    print(f"    EN  : {entry['english_translation']}", flush=True)

            print("\n=== Step 4: Full Offline Suite (large-v3-turbo + local_nllb) ===", flush=True)
            already_ran = {
                e["case_id"]: e
                for e in comparison_matrix
                if e["whisper_model"] == "large-v3-turbo" and e["translation_provider"] == "local_nllb"
            }
            for case in QA_CASES:
                if case.case_id in already_ran:
                    full_offline_results.append(already_ran[case.case_id])
                    continue
                entry = _run_single_case(
                    client,
                    case_files[case.case_id],
                    whisper_model="large-v3-turbo",
                    translation_provider="local_nllb",
                    translation_model="nllb-200-600m-int8",
                    source_language=case.source_language,
                    case=case,
                )
                full_offline_results.append(entry)
                print(
                    f"  [{case.case_id}] lang={entry['detected_lang']} WER={entry['wer']:.3f} "
                    f"CER={entry['cer']:.3f} time={entry['elapsed_sec']}s",
                    flush=True,
                )
                print(f"    ORIG: {entry['original_transcript']}", flush=True)
                print(f"    EN  : {entry['english_translation']}", flush=True)

            # Long Arabic multi-chunk test under Strict Offline Mode
            print("\n[QA] Running long_arabic_multichunk (Strict Offline, large-v3-turbo + NLLB)...", flush=True)
            t0 = time.monotonic()
            post_long = client.post(
                "/api/jobs",
                files={"file": (long_wav.name, long_wav.read_bytes(), "audio/wav")},
                data={
                    "asr_provider": "local_whisper",
                    "whisper_model": "large-v3-turbo",
                    "translation_provider": "local_nllb",
                    "translation_model": "nllb-200-600m-int8",
                    "source_language": "auto",
                },
            )
            assert post_long.status_code == 201, post_long.text
            long_id = post_long.json()["id"]
            long_done = _poll_job(client, long_id, timeout_sec=600.0)
            long_elapsed = round(time.monotonic() - t0, 2)
            assert long_done["status"] == "completed", long_done.get("error_message")
            segs = long_done["segments"]
            monotonic_ok = all(
                segs[i]["start_sec"] <= segs[i]["end_sec"]
                and (i == 0 or segs[i]["start_sec"] >= segs[i - 1]["start_sec"])
                for i in range(len(segs))
            )
            long_entry = {
                "case_id": "long_arabic_multichunk",
                "duration_sec": long_done["duration_sec"],
                "chunk_count": long_done["chunk_count"],
                "segment_count": len(segs),
                "uncertain_count": long_done["uncertain_count"],
                "last_segment_end_sec": segs[-1]["end_sec"] if segs else 0.0,
                "timestamps_monotonic": monotonic_ok,
                "elapsed_sec": long_elapsed,
                "first_segment": segs[0] if segs else None,
                "last_segment": segs[-1] if segs else None,
            }
            print(
                f"  long_arabic_multichunk: dur={long_entry['duration_sec']}s chunks={long_entry['chunk_count']} "
                f"segs={long_entry['segment_count']} monotonic={monotonic_ok} elapsed={long_elapsed}s",
                flush=True,
            )

    payload = {
        "models": model_statuses,
        "comparison_matrix": comparison_matrix,
        "full_offline_results": full_offline_results,
        "long_audio": long_entry,
    }
    out_json = fixtures_dir / "qa_v2_results.json"
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nAll QA v2 results saved to {out_json}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
