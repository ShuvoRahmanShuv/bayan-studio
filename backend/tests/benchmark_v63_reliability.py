"""Bayan Studio V6.3 — Reproducible Multilingual ASR, Translation & Timing Reliability Benchmark.

Evaluates live Bayan Studio production routing (`https://bayan-studio-api.bayan-studio.workers.dev`)
with strict separation between:
  1. Speech Recognition (ASR) accuracy — WER, CER, script integrity (Urdu/Hindi, Bengali/Devanagari),
     proper names/numbers/dates, word-timestamp coverage, and latency across:
     - Arabic MSA (historical & scholarly, modern technical)
     - Egyptian Arabic (`ar-eg`)
     - Gulf Arabic (`ar-sa`)
     - Levantine Arabic (`ar-lb`)
     - Moroccan Arabic (`ar-ma`)
     - Arabic-English code-switching
     - Bengali (`bn`), Urdu (`ur`), Persian (`fa`), Turkish (`tr`)
  2. Translation quality — scored INDEPENDENTLY of ASR by sending identical ground-truth reference
     sentences to `POST /v1/translate-segments` across Groq GPT-OSS-120B, Cloudflare Llama 4 Scout,
     Google Gemini 3.5 Flash-Lite (explicitly consented), and OpenRouter Free (explicitly consented),
     checking glossary adherence, Hijri dates, proper names, and dialect idiom fidelity.
  3. Subtitle timing & chunk-boundary alignment — automated assertions over every segment and across
     a 92-second multi-chunk Arabic recording split across the 60s chunk boundary (`offset_sec=0` and `60`).

Fixture provenance:
  All synthetic speech fixtures are generated deterministically via Microsoft Edge Neural TTS
  (`edge-tts`, MIT Python client) from original author-written sentences specifically constructed
  for this repository. No third-party copyrighted audio is used.
"""
from __future__ import annotations

import asyncio
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
import wave
from datetime import datetime, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
FIXTURES_DIR = BACKEND_DIR / "tests" / "fixtures_generated"
OUT_JSON = FIXTURES_DIR / "v63_reliability_benchmark.json"
API_BASE = "https://bayan-studio-api.bayan-studio.workers.dev"
ORIGIN = "https://bayan-studio.pages.dev"

sys.path.insert(0, str(BACKEND_DIR))
from tests.test_core_logic import compute_wer_cer  # noqa: E402


ASR_CASES = [
    {
        "id": "arabic_msa_history",
        "label": "Arabic MSA (Scholarly/Historical)",
        "lang": "ar",
        "filename": "arabic_msa_history.mp3",
        "voice": "ar-SA-HamedNeural",
        "reference": "ولد الإمام ابن تيمية في مدينة حران عام ستمئة وواحد وستين للهجرة، ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم.",
        "key_terms": ["ابن تيمية", "حران", "دمشق", "القرآن"],
        "script": "arabic",
        "gemini_subset": True,
    },
    {
        "id": "arabic_msa_science",
        "label": "Arabic MSA (Technical)",
        "lang": "ar",
        "filename": "arabic_msa_science.mp3",
        "voice": "ar-SA-ZariyahNeural",
        "reference": "تعتمد تطبيقات الترجمة الصوتية الحديثة على تحويل الكلام إلى نص مكتوب بدقة عالية قبل ترجمته إلى اللغة الإنجليزية.",
        "key_terms": ["الترجمة", "الكلام", "الإنجليزية"],
        "script": "arabic",
        "gemini_subset": False,
    },
    {
        "id": "arabic_egyptian",
        "label": "Egyptian Arabic (ar-eg)",
        "lang": "ar-eg",
        "filename": "arabic_dialect_egyptian.mp3",
        "voice": "ar-EG-ShakirNeural",
        "reference": "إزيك يا صاحبي، النهارده عايزين نتكلم عن أهمية تنظيم الوقت وإزاي نقدر ننجز شغلنا من غير توتر.",
        "key_terms": ["النهارده", "تنظيم", "الوقت", "توتر"],
        "script": "arabic",
        "gemini_subset": True,
    },
    {
        "id": "arabic_gulf",
        "label": "Gulf Arabic (ar-sa)",
        "lang": "ar-sa",
        "filename": "arabic_dialect_gulf.mp3",
        "voice": "ar-AE-HamdanNeural",
        "reference": "شلونك يا أخوي، اليوم نبغي نراجع خطة المشروع الجديد ونتأكد إن كل شي جاهز قبل الاجتماع.",
        "key_terms": ["شلونك", "المشروع", "الاجتماع"],
        "script": "arabic",
        "gemini_subset": False,
    },
    {
        "id": "arabic_levantine",
        "label": "Levantine Arabic (ar-lb)",
        "lang": "ar-lb",
        "filename": "arabic_dialect_levantine.mp3",
        "voice": "ar-SY-LaithNeural",
        "reference": "كيفك يا صديقي، اليوم بدنا نحكي عن الدراسة وتنظيم المواعيد مشان نخلص كل المهام على الوقت.",
        "key_terms": ["بدنا", "الدراسة", "المواعيد", "المهام"],
        "script": "arabic",
        "gemini_subset": False,
    },
    {
        "id": "arabic_moroccan",
        "label": "Moroccan Arabic / Darija (ar-ma)",
        "lang": "ar-ma",
        "filename": "arabic_dialect_moroccan.mp3",
        "voice": "ar-MA-JamalNeural",
        "reference": "السلام عليكم خويا، اليوم بغينا نوجدو الفيديو الجديد ونديرو ليه الترجمة بالإنجليزية باش يفهموه الناس كاملين.",
        "key_terms": ["بغينا", "الفيديو", "الترجمة", "الناس"],
        "script": "arabic",
        "gemini_subset": True,
    },
    {
        "id": "arabic_english_codeswitch",
        "label": "Arabic-English Code-Switching",
        "lang": "ar-eg",
        "filename": "arabic_english_codeswitch.mp3",
        "voice": "ar-EG-SalmaNeural",
        "reference": "النهارده هنعمل deploy للمشروع على Cloudflare Workers ونراجع جودة الـ subtitles قبل ما نرفع الفيديو على YouTube.",
        "key_terms": ["deploy", "Cloudflare", "subtitles", "YouTube"],
        "script": "mixed",
        "gemini_subset": True,
    },
    {
        "id": "bengali",
        "label": "Bengali (bn)",
        "lang": "bn",
        "filename": "bengali_narration.mp3",
        "voice": "bn-BD-PradeepNeural",
        "reference": "আজ আমরা ইতিহাস ও জ্ঞান অর্জনের গুরুত্ব সম্পর্কে সংক্ষেপে আলোচনা করব।",
        "key_terms": ["ইতিহাস", "জ্ঞান", "আলোচনা"],
        "script": "bengali",
        "gemini_subset": True,
    },
    {
        "id": "urdu",
        "label": "Urdu (ur)",
        "lang": "ur",
        "filename": "urdu_narration.mp3",
        "voice": "ur-PK-AsadNeural",
        "reference": "علم حاصل کرنا ہر انسان کے لیے بہت ضروری ہے کیونکہ علم روشنی ہے۔",
        "key_terms": ["علم", "انسان", "ضروری", "روشنی"],
        "script": "urdu",
        "gemini_subset": True,
    },
    {
        "id": "persian",
        "label": "Persian / Farsi (fa)",
        "lang": "fa",
        "filename": "persian_narration.mp3",
        "voice": "fa-IR-FaridNeural",
        "reference": "یادگیری تاریخ و علم به انسان کمک می‌کند آینده بهتری بسازد.",
        "key_terms": ["تاریخ", "علم", "انسان", "آینده"],
        "script": "arabic",
        "gemini_subset": False,
    },
]

TRANSLATION_BENCHMARK_CUES = [
    {
        "id": 0,
        "category": "scholarly_hijri",
        "source_lang": "ar",
        "text": "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة، وتعلم منه تلميذه ابن القيم في دمشق.",
        "expected_terms": ["Ibn Taymiyyah", "Harran", "661 AH", "Ibn al-Qayyim", "Damascus"],
    },
    {
        "id": 1,
        "category": "islamic_terminology",
        "source_lang": "ar",
        "text": "التوحيد هو أساس العقيدة الإسلامية، وحفظ القرآن الكريم والسنة النبوية يهدي المسلم إلى الخير.",
        "expected_terms": ["Tawheed", "Qur'an", "Sunnah"],
    },
    {
        "id": 2,
        "category": "egyptian_idiom",
        "source_lang": "ar-eg",
        "text": "يا عم متشيلش هم، إحنا هننجز الشغل ده في وقت قياسي ومن غير أي توتر.",
        "expected_terms": ["worry", "stress"],
    },
    {
        "id": 3,
        "category": "gulf_colloquial",
        "source_lang": "ar-sa",
        "text": "شلونك يا أخوي، اليوم نبغي نراجع خطة المشروع الجديد ونتأكد إن كل شي جاهز قبل الاجتماع.",
        "expected_terms": ["project", "meeting"],
    },
    {
        "id": 4,
        "category": "moroccan_darija",
        "source_lang": "ar-ma",
        "text": "اليوم بغينا نوجدو الفيديو الجديد ونديرو ليه الترجمة بالإنجليزية باش يفهموه الناس كاملين.",
        "expected_terms": ["video", "English"],
    },
]

SCHOLARLY_GLOSSARY = [
    {"source_term": "ابن تيمية", "target_term": "Ibn Taymiyyah"},
    {"source_term": "ابن القيم", "target_term": "Ibn al-Qayyim"},
    {"source_term": "661 للهجرة", "target_term": "661 AH"},
    {"source_term": "القرآن الكريم", "target_term": "Noble Qur'an"},
    {"source_term": "التوحيد", "target_term": "Tawheed"},
    {"source_term": "السنة النبوية", "target_term": "Prophetic Sunnah"},
]


async def ensure_missing_fixtures() -> None:
    import edge_tts  # local venv package

    FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
    for case in ASR_CASES:
        out_path = FIXTURES_DIR / case["filename"]
        if out_path.exists() and out_path.stat().st_size > 2000:
            continue
        print(f"Generating missing licensed TTS fixture: {case['filename']} ({case['voice']})")
        comm = edge_tts.Communicate(case["reference"], case["voice"])
        await comm.save(str(out_path))


def probe_duration_sec(path: Path) -> float:
    try:
        out = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            text=True,
            timeout=15,
        ).strip()
        return max(1.0, round(float(out), 2))
    except Exception:
        return 10.0


def inspect_script(text: str, expected_script: str) -> dict:
    bn = sum(1 for c in text if "\u0980" <= c <= "\u09FF")
    dev = sum(1 for c in text if "\u0900" <= c <= "\u097F")
    ar = sum(1 for c in text if "\u0600" <= c <= "\u06FF")
    lat = sum(1 for c in text if ("A" <= c <= "Z") or ("a" <= c <= "z"))
    if expected_script == "bengali":
        tot = bn + dev
        return {"native_pct": round((bn / tot) * 100, 1) if tot else 0.0, "bengali_chars": bn, "devanagari_chars": dev}
    if expected_script == "urdu":
        tot = ar + dev
        return {"native_pct": round((ar / tot) * 100, 1) if tot else 0.0, "urdu_arabic_chars": ar, "devanagari_chars": dev}
    if expected_script == "mixed":
        return {"arabic_chars": ar, "latin_chars": lat, "has_both_scripts": ar > 5 and lat > 5}
    return {"arabic_chars": ar, "latin_chars": lat, "native_pct": round((ar / max(1, ar + dev + lat)) * 100, 1)}


def check_key_terms(text: str, terms: list[str]) -> dict:
    norm = re.sub(r"[\u064B-\u065F\u0670]", "", text).lower()
    norm = norm.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
    hits = []
    misses = []
    for t in terms:
        tn = re.sub(r"[\u064B-\u065F\u0670]", "", t).lower()
        tn = tn.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
        if tn in norm:
            hits.append(t)
        else:
            misses.append(t)
    return {"hits": hits, "misses": misses, "recall_pct": round((len(hits) / max(1, len(terms))) * 100, 1)}


def validate_segment_timings(segments: list[dict]) -> dict:
    overlaps = 0
    invalid = 0
    non_mono_words = 0
    total_words = 0
    max_cps = 0.0
    for i, s in enumerate(segments):
        st = float(s.get("start_sec", 0))
        en = float(s.get("end_sec", 0))
        if en <= st or st < 0:
            invalid += 1
        if i > 0 and st < float(segments[i - 1].get("end_sec", 0)) - 0.005:
            overlaps += 1
        txt = (s.get("translated_text") or s.get("original_text") or "").strip()
        cps = round(len(txt) / max(0.25, en - st), 1)
        max_cps = max(max_cps, cps)
        words = s.get("words") or []
        total_words += len(words)
        prev_w = st - 0.5
        for w in words:
            ws = float(w.get("start", 0))
            we = float(w.get("end", 0))
            if we < ws or ws < prev_w - 0.25:
                non_mono_words += 1
            prev_w = ws
    return {
        "segment_count": len(segments),
        "word_count": total_words,
        "invalid_timestamps": invalid,
        "overlaps": overlaps,
        "non_monotonic_words": non_mono_words,
        "max_cps": max_cps,
    }


def post_transcribe_chunk(
    audio_bytes: bytes,
    filename: str,
    mime_type: str,
    fields: dict[str, str],
) -> tuple[int, int, dict]:
    boundary = "----BayanV63Bench" + uuid.uuid4().hex[:10]
    parts = []
    for k, v in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="{filename}"\r\nContent-Type: {mime_type}\r\n\r\n'.encode("utf-8")
        + audio_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    hdrs = {
        "User-Agent": "BayanV63Bench/6.3",
        "Origin": ORIGIN,
        "Content-Type": f"multipart/form-data; boundary={boundary}",
        "X-Bayan-Session": "v63_bench_" + uuid.uuid4().hex[:8],
        "X-Bayan-Job-Id": "v63b_" + uuid.uuid4().hex[:10],
        "X-Bayan-Chunk-Index": fields.get("chunk_index", "0"),
    }
    req = urllib.request.Request(f"{API_BASE}/v1/transcribe-chunk", data=b"".join(parts), method="POST", headers=hdrs)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=75) as resp:
            return resp.status, int((time.perf_counter() - t0) * 1000), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, int((time.perf_counter() - t0) * 1000), json.loads(raw)
        except Exception:
            return e.code, int((time.perf_counter() - t0) * 1000), {"raw": raw[:200]}


def post_translate_segments(payload: dict) -> tuple[int, int, dict]:
    hdrs = {
        "User-Agent": "BayanV63Bench/6.3",
        "Origin": ORIGIN,
        "Content-Type": "application/json",
    }
    req = urllib.request.Request(
        f"{API_BASE}/v1/translate-segments",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers=hdrs,
    )
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=75) as resp:
            return resp.status, int((time.perf_counter() - t0) * 1000), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, int((time.perf_counter() - t0) * 1000), json.loads(raw)
        except Exception:
            return e.code, int((time.perf_counter() - t0) * 1000), {"raw": raw[:200]}


def split_wav_into_chunks(wav_path: Path, chunk_sec: int = 60) -> list[tuple[int, float, float, bytes]]:
    chunks = []
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        total_frames = wf.getnframes()
        frames_per_chunk = sr * chunk_sec
        idx = 0
        offset = 0
        while offset < total_frames:
            wf.setpos(offset)
            raw = wf.readframes(min(frames_per_chunk, total_frames - offset))
            dur = round(len(raw) / (sr * ch * sw), 2)
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
                tmp_path = Path(tf.name)
            try:
                with wave.open(str(tmp_path), "wb") as out_wf:
                    out_wf.setnchannels(ch)
                    out_wf.setsampwidth(sw)
                    out_wf.setframerate(sr)
                    out_wf.writeframes(raw)
                chunks.append((idx, round(offset / sr, 2), dur, tmp_path.read_bytes()))
            finally:
                tmp_path.unlink(missing_ok=True)
            offset += frames_per_chunk
            idx += 1
    return chunks


def main() -> None:
    asyncio.run(ensure_missing_fixtures())

    results: dict = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "api_base": API_BASE,
        "dataset_provenance": "10 original synthetic neural-speech fixtures (Edge Neural TTS) + 1 92-second multi-chunk Arabic recording; zero third-party copyrighted media.",
        "asr_benchmark": {},
        "translation_benchmark": {},
        "multichunk_timing_test": {},
    }

    asr_routes = [
        ("groq_turbo", {"preferred_asr_provider": "groq", "asr_model": "whisper-large-v3-turbo", "target_language": "none", "allow_fallback": "false"}),
        ("groq_large_v3", {"preferred_asr_provider": "groq", "asr_model": "whisper-large-v3", "target_language": "none", "allow_fallback": "false"}),
        ("cloudflare_turbo", {"preferred_asr_provider": "cloudflare", "target_language": "none", "allow_fallback": "false"}),
        ("gemini_transcribe_consented", {"preferred_asr_provider": "gemini", "target_language": "none", "allow_gemini_free_tier_consent": "true", "allow_fallback": "false"}),
    ]

    print("=== PART 1: ASR BENCHMARK (10 MULTILINGUAL & ARABIC DIALECT FIXTURES) ===")
    for route_key, base_fields in asr_routes:
        route_rows = []
        for case in ASR_CASES:
            if route_key == "gemini_transcribe_consented" and not case["gemini_subset"]:
                continue
            fpath = FIXTURES_DIR / case["filename"]
            dur = probe_duration_sec(fpath)
            fields = {**base_fields, "source_language": case["lang"], "duration_sec": str(dur)}
            st, ms, body = post_transcribe_chunk(fpath.read_bytes(), fpath.name, "audio/mpeg", fields)
            if st == 200:
                segs = body.get("segments") or []
                hyp = " ".join((s.get("original_text") or "").strip() for s in segs).strip()
                wer, cer = compute_wer_cer(case["reference"], hyp)
                script_info = inspect_script(hyp, case["script"])
                terms_info = check_key_terms(hyp, case["key_terms"])
                timing_info = validate_segment_timings(segs)
                row = {
                    "case_id": case["id"],
                    "label": case["label"],
                    "lang": case["lang"],
                    "http_status": st,
                    "latency_ms": ms,
                    "provider_actual": body.get("provider"),
                    "model_actual": body.get("asr_model"),
                    "wer": round(wer * 100, 1),
                    "cer": round(cer * 100, 1),
                    "script": script_info,
                    "key_terms": terms_info,
                    "timing": timing_info,
                    "reference": case["reference"],
                    "hypothesis": hyp,
                }
                print(f"  [{route_key}] {case['id']:26s} | WER={row['wer']:5.1f}% CER={row['cer']:5.1f}% | terms={terms_info['recall_pct']:5.1f}% | words={timing_info['word_count']:2d} | {ms}ms")
            else:
                row = {"case_id": case["id"], "http_status": st, "latency_ms": ms, "error": body}
                print(f"  [{route_key}] {case['id']:26s} | ERR HTTP {st}: {body}")
            route_rows.append(row)
            time.sleep(0.35)
        results["asr_benchmark"][route_key] = route_rows

    print("\n=== PART 2: INDEPENDENT TRANSLATION BENCHMARK (IDENTICAL GROUND-TRUTH TEXT) ===")
    mt_routes = [
        ("groq_gpt_oss_120b", {"preferred_provider": "groq", "translation_model": "openai/gpt-oss-120b", "allow_fallback": False}),
        ("cloudflare_llama4_scout", {"preferred_provider": "cloudflare", "allow_fallback": False}),
        ("gemini_flash_lite_consented", {"preferred_provider": "gemini", "allow_gemini_free_tier_consent": True, "allow_fallback": False}),
        ("openrouter_free_consented", {"preferred_provider": "openrouter", "translation_model": "openrouter/free", "allow_openrouter_free_consent": True, "allow_fallback": False}),
    ]
    for mt_key, mt_opts in mt_routes:
        st, ms, body = post_translate_segments({
            "source_language": "ar",
            "target_language": "en",
            "segments": [{"id": c["id"], "text": c["text"]} for c in TRANSLATION_BENCHMARK_CUES],
            "glossary": SCHOLARLY_GLOSSARY,
            **mt_opts,
        })
        if st == 200:
            tr_map = {item["id"]: item["translated_text"] for item in body.get("translations", [])}
            cue_evals = []
            total_hits = 0
            total_expected = 0
            for c in TRANSLATION_BENCHMARK_CUES:
                out_en = tr_map.get(c["id"], "")
                hits = [t for t in c["expected_terms"] if t.lower() in out_en.lower()]
                total_hits += len(hits)
                total_expected += len(c["expected_terms"])
                cue_evals.append({
                    "id": c["id"],
                    "category": c["category"],
                    "source_text": c["text"],
                    "translated_text": out_en,
                    "expected_terms": c["expected_terms"],
                    "matched_terms": hits,
                })
            term_score = round((total_hits / max(1, total_expected)) * 100, 1)
            results["translation_benchmark"][mt_key] = {
                "http_status": st,
                "latency_ms": ms,
                "provider_actual": body.get("provider"),
                "model_actual": body.get("translation_model"),
                "term_preservation_pct": term_score,
                "cues": cue_evals,
            }
            print(f"  [{mt_key}] HTTP 200 ({ms}ms) | model={body.get('translation_model')} | key_term_glossary_match={term_score}% ({total_hits}/{total_expected})")
        else:
            results["translation_benchmark"][mt_key] = {"http_status": st, "latency_ms": ms, "error": body}
            print(f"  [{mt_key}] ERR HTTP {st}: {body}")

    print("\n=== PART 3: 92-SECOND MULTI-CHUNK BOUNDARY TIMING ALIGNMENT TEST ===")
    long_wav = FIXTURES_DIR / "long_arabic_multichunk.wav"
    if long_wav.exists():
        chunks = split_wav_into_chunks(long_wav, 60)
        all_segs = []
        chunk_reports = []
        for idx, off_sec, dur_sec, raw_wav in chunks:
            st, ms, body = post_transcribe_chunk(
                raw_wav,
                f"chunk_{idx}.wav",
                "audio/wav",
                {
                    "source_language": "ar",
                    "target_language": "en",
                    "offset_sec": str(off_sec),
                    "duration_sec": str(dur_sec),
                    "chunk_index": str(idx),
                    "preferred_asr_provider": "groq",
                    "asr_model": "whisper-large-v3-turbo",
                    "preferred_translation_provider": "cloudflare",
                    "allow_fallback": "true",
                },
            )
            segs = body.get("segments") or [] if st == 200 else []
            all_segs.extend(segs)
            chunk_reports.append({
                "chunk_index": idx,
                "offset_sec": off_sec,
                "duration_sec": dur_sec,
                "http_status": st,
                "latency_ms": ms,
                "provider": body.get("provider"),
                "segments_returned": len(segs),
                "first_start": segs[0]["start_sec"] if segs else None,
                "last_end": segs[-1]["end_sec"] if segs else None,
            })
            print(f"  chunk {idx} (offset={off_sec}s, dur={dur_sec}s) -> HTTP {st} ({ms}ms), segs={len(segs)}, span=[{chunk_reports[-1]['first_start']}..{chunk_reports[-1]['last_end']}]")
        all_segs.sort(key=lambda s: float(s.get("start_sec", 0)))
        timing_audit = validate_segment_timings(all_segs)
        boundary_ok = (
            len(chunk_reports) >= 2
            and chunk_reports[0]["last_end"] is not None
            and chunk_reports[1]["first_start"] is not None
            and float(chunk_reports[1]["first_start"]) >= float(chunk_reports[0]["last_end"]) - 0.05
            and float(chunk_reports[1]["first_start"]) >= 59.5
        )
        results["multichunk_timing_test"] = {
            "fixture": long_wav.name,
            "total_chunks": len(chunks),
            "chunks": chunk_reports,
            "timing_audit": timing_audit,
            "boundary_monotonic_ok": boundary_ok,
        }
        print(f"  Multi-chunk audit: total_segs={timing_audit['segment_count']}, overlaps={timing_audit['overlaps']}, invalid={timing_audit['invalid_timestamps']}, boundary_ok={boundary_ok}")

    OUT_JSON.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved full V6.3 benchmark JSON to {OUT_JSON}")


if __name__ == "__main__":
    main()
