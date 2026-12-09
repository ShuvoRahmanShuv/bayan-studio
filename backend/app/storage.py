from __future__ import annotations

import json
import re
import sqlite3
import threading
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.formatter import is_rtl_language, strip_bidi_controls
from app.glossary import DEFAULT_GLOSSARY_ENTRIES
from app.models import (
    ExportRecord,
    GlossaryEntryModel,
    JobDetail,
    JobStatus,
    JobSummary,
    SegmentModel,
)
from app.style_presets import BUILTIN_PRESETS, CaptionStyle, StylePresetItem
from app.subtitle_sync import compute_cps


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class JobRepository:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self._init_db()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=30.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute("PRAGMA journal_mode = WAL;")
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_db(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    media_kind TEXT NOT NULL,
                    file_size_bytes INTEGER NOT NULL,
                    duration_sec REAL,
                    video_width INTEGER,
                    video_height INTEGER,
                    video_fps REAL,
                    status TEXT NOT NULL,
                    stage_message TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    asr_provider TEXT NOT NULL,
                    translation_provider TEXT NOT NULL,
                    translation_model TEXT NOT NULL DEFAULT 'nllb-200-600m-int8',
                    whisper_model TEXT NOT NULL,
                    source_language TEXT NOT NULL,
                    target_language TEXT NOT NULL DEFAULT 'en',
                    detected_language TEXT,
                    detected_language_probability REAL,
                    enable_diarization INTEGER NOT NULL DEFAULT 0,
                    chunk_count INTEGER NOT NULL DEFAULT 1,
                    style_json TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS segments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL,
                    seq INTEGER NOT NULL,
                    start_sec REAL NOT NULL,
                    end_sec REAL NOT NULL,
                    speaker TEXT,
                    original_text TEXT NOT NULL,
                    english_text TEXT NOT NULL,
                    confidence REAL,
                    uncertain INTEGER NOT NULL DEFAULT 0,
                    uncertainty_reason TEXT,
                    edited INTEGER NOT NULL DEFAULT 0,
                    words_json TEXT,
                    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS exports (
                    id TEXT PRIMARY KEY,
                    job_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    stage_message TEXT NOT NULL DEFAULT '',
                    resolution TEXT NOT NULL DEFAULT 'original',
                    encoder_requested TEXT NOT NULL DEFAULT 'auto',
                    encoder_used TEXT NOT NULL DEFAULT '',
                    caption_mode TEXT NOT NULL DEFAULT 'translated',
                    burn_in INTEGER NOT NULL DEFAULT 1,
                    soft_subtitles INTEGER NOT NULL DEFAULT 0,
                    output_path TEXT NOT NULL,
                    file_size_bytes INTEGER NOT NULL DEFAULT 0,
                    duration_sec REAL,
                    style_json TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS custom_presets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Custom',
                    description TEXT NOT NULL DEFAULT '',
                    style_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS glossary_entries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    source_term TEXT NOT NULL,
                    target_term TEXT NOT NULL,
                    source_lang TEXT NOT NULL DEFAULT 'ar',
                    target_lang TEXT NOT NULL DEFAULT 'en',
                    aliases TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_segments_job_seq
                    ON segments(job_id, seq);
                CREATE INDEX IF NOT EXISTS idx_jobs_created_at
                    ON jobs(created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_exports_job_created
                    ON exports(job_id, created_at DESC);
                """
            )
            self._migrate_columns(conn)
            self._seed_default_glossary(conn)

    def _migrate_columns(self, conn: sqlite3.Connection) -> None:
        job_cols = {row["name"] for row in conn.execute("PRAGMA table_info(jobs)").fetchall()}
        migrations = [
            ("translation_model", "TEXT NOT NULL DEFAULT 'nllb-200-600m-int8'"),
            ("video_width", "INTEGER"),
            ("video_height", "INTEGER"),
            ("video_fps", "REAL"),
            ("target_language", "TEXT NOT NULL DEFAULT 'en'"),
            ("style_json", "TEXT"),
        ]
        for col, ddl in migrations:
            if col not in job_cols:
                conn.execute(f"ALTER TABLE jobs ADD COLUMN {col} {ddl}")

        seg_cols = {row["name"] for row in conn.execute("PRAGMA table_info(segments)").fetchall()}
        if "uncertain" not in seg_cols:
            conn.execute("ALTER TABLE segments ADD COLUMN uncertain INTEGER NOT NULL DEFAULT 0")
        if "uncertainty_reason" not in seg_cols:
            conn.execute("ALTER TABLE segments ADD COLUMN uncertainty_reason TEXT")
        if "words_json" not in seg_cols:
            conn.execute("ALTER TABLE segments ADD COLUMN words_json TEXT")

    def _seed_default_glossary(self, conn: sqlite3.Connection) -> None:
        seeded = conn.execute(
            "SELECT value FROM app_settings WHERE key = 'glossary_seeded'"
        ).fetchone()
        if seeded is not None:
            return
        count = conn.execute("SELECT COUNT(*) AS cnt FROM glossary_entries").fetchone()["cnt"]
        if count == 0:
            conn.executemany(
                """
                INSERT INTO glossary_entries (source_term, target_term, source_lang, target_lang, aliases)
                VALUES (?, ?, ?, ?, ?)
                """,
                [
                    (
                        str(item["source_term"]),
                        str(item["target_term"]),
                        str(item["source_lang"]),
                        str(item["target_lang"]),
                        str(item["aliases"]),
                    )
                    for item in DEFAULT_GLOSSARY_ENTRIES
                ],
            )
        conn.execute(
            "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('glossary_seeded', '1')"
        )

    def get_setting(self, key: str, default: str | None = None) -> str | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
            return str(row["value"]) if row is not None else default

    def set_setting(self, key: str, value: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO app_settings (key, value) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (key, value),
            )

    def mark_interrupted_jobs_failed(self) -> int:
        active = (
            JobStatus.QUEUED.value,
            JobStatus.DOWNLOADING_MODEL.value,
            JobStatus.EXTRACTING.value,
            JobStatus.TRANSCRIBING.value,
            JobStatus.TRANSLATING.value,
        )
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                UPDATE jobs
                SET status = ?,
                    stage_message = ?,
                    error_message = ?,
                    updated_at = ?
                WHERE status IN (?, ?, ?, ?, ?)
                """,
                (
                    JobStatus.FAILED.value,
                    "Interrupted by server restart",
                    "Server restarted while this job was in progress. Click Re-run to process it again.",
                    now,
                    *active,
                ),
            )
            conn.execute(
                """
                UPDATE exports
                SET status = 'failed',
                    stage_message = 'Interrupted by server restart',
                    error_message = 'Server restarted during MP4 rendering. Click Retry to render again.',
                    updated_at = ?
                WHERE status IN ('queued', 'rendering')
                """,
                (now,),
            )
            return cur.rowcount

    def create_job(
        self,
        *,
        job_id: str,
        filename: str,
        stored_path: Path,
        media_kind: str,
        file_size_bytes: int,
        duration_sec: float | None,
        video_width: int | None,
        video_height: int | None,
        video_fps: float | None,
        asr_provider: str,
        translation_provider: str,
        translation_model: str,
        whisper_model: str,
        source_language: str,
        target_language: str,
        style: CaptionStyle,
        enable_diarization: bool,
    ) -> JobSummary:
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO jobs (
                    id, filename, stored_path, media_kind, file_size_bytes,
                    duration_sec, video_width, video_height, video_fps,
                    status, stage_message, progress,
                    asr_provider, translation_provider, translation_model, whisper_model,
                    source_language, target_language, enable_diarization, chunk_count,
                    style_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (
                    job_id,
                    filename,
                    str(stored_path),
                    media_kind,
                    file_size_bytes,
                    duration_sec,
                    video_width,
                    video_height,
                    video_fps,
                    JobStatus.QUEUED.value,
                    "Queued for local caption generation",
                    0,
                    asr_provider,
                    translation_provider,
                    translation_model,
                    whisper_model,
                    source_language,
                    target_language,
                    1 if enable_diarization else 0,
                    style.model_dump_json(),
                    now,
                    now,
                ),
            )
        summary = self.get_job_summary(job_id)
        assert summary is not None
        return summary

    def update_job(self, job_id: str, **fields: Any) -> None:
        if not fields:
            return
        allowed = {
            "media_kind",
            "duration_sec",
            "video_width",
            "video_height",
            "video_fps",
            "status",
            "stage_message",
            "progress",
            "asr_provider",
            "translation_provider",
            "translation_model",
            "whisper_model",
            "source_language",
            "target_language",
            "detected_language",
            "detected_language_probability",
            "enable_diarization",
            "chunk_count",
            "style_json",
            "error_message",
        }
        filtered: dict[str, Any] = {}
        for k, v in fields.items():
            if k not in allowed:
                continue
            if isinstance(v, JobStatus):
                v = v.value
            elif k == "enable_diarization":
                v = 1 if v else 0
            filtered[k] = v

        if not filtered:
            return
        filtered["updated_at"] = utc_now_iso()

        assignments = ", ".join(f"{col} = ?" for col in filtered)
        values = list(filtered.values()) + [job_id]
        with self._lock, self._connect() as conn:
            conn.execute(f"UPDATE jobs SET {assignments} WHERE id = ?", values)

    def save_job_style(self, job_id: str, style: CaptionStyle) -> CaptionStyle | None:
        if self.get_job_row(job_id) is None:
            return None
        self.update_job(job_id, style_json=style.model_dump_json())
        return style

    def replace_segments(self, job_id: str, segments: list[dict[str, Any]]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM segments WHERE job_id = ?", (job_id,))
            conn.executemany(
                """
                INSERT INTO segments (
                    job_id, seq, start_sec, end_sec, speaker,
                    original_text, english_text, confidence,
                    uncertain, uncertainty_reason, edited, words_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        job_id,
                        idx,
                        round(max(0.0, float(seg["start_sec"])), 3),
                        round(max(float(seg["start_sec"]) + 0.05, float(seg["end_sec"])), 3),
                        seg.get("speaker"),
                        str(seg.get("original_text", "")),
                        str(seg.get("english_text", "")),
                        seg.get("confidence"),
                        1 if seg.get("uncertain") else 0,
                        seg.get("uncertainty_reason"),
                        1 if seg.get("edited") else 0,
                        json.dumps(seg.get("words") or [], ensure_ascii=False),
                    )
                    for idx, seg in enumerate(segments, start=1)
                ],
            )
            conn.execute(
                "UPDATE jobs SET updated_at = ? WHERE id = ?",
                (utc_now_iso(), job_id),
            )

    def _resequence_segments(self, conn: sqlite3.Connection, job_id: str) -> None:
        rows = conn.execute(
            "SELECT id FROM segments WHERE job_id = ? ORDER BY start_sec ASC, id ASC",
            (job_id,),
        ).fetchall()
        for seq_idx, row in enumerate(rows, start=1):
            conn.execute("UPDATE segments SET seq = ? WHERE id = ?", (seq_idx, row["id"]))

    def update_segment(
        self,
        job_id: str,
        segment_id: int,
        *,
        original_text: str | None = None,
        english_text: str | None = None,
        speaker: str | None = None,
        update_speaker: bool = False,
        start_sec: float | None = None,
        end_sec: float | None = None,
    ) -> SegmentModel | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM segments WHERE id = ? AND job_id = ?",
                (segment_id, job_id),
            ).fetchone()
            if row is None:
                return None

            new_original = row["original_text"] if original_text is None else original_text
            new_english = row["english_text"] if english_text is None else english_text
            new_speaker = speaker if update_speaker else row["speaker"]
            new_start = round(max(0.0, float(row["start_sec"] if start_sec is None else start_sec)), 3)
            raw_end = float(row["end_sec"] if end_sec is None else end_sec)
            new_end = round(max(new_start + 0.1, raw_end), 3)

            conn.execute(
                """
                UPDATE segments
                SET original_text = ?, english_text = ?, speaker = ?,
                    start_sec = ?, end_sec = ?,
                    edited = 1, uncertain = 0, uncertainty_reason = NULL
                WHERE id = ? AND job_id = ?
                """,
                (new_original, new_english, new_speaker, new_start, new_end, segment_id, job_id),
            )
            self._resequence_segments(conn, job_id)
            conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            updated = conn.execute(
                "SELECT * FROM segments WHERE id = ? AND job_id = ?",
                (segment_id, job_id),
            ).fetchone()
            return self._row_to_segment(updated) if updated else None

    def insert_segment(
        self,
        job_id: str,
        *,
        start_sec: float,
        end_sec: float,
        original_text: str,
        english_text: str,
        speaker: str | None = None,
    ) -> SegmentModel:
        s_val = round(max(0.0, start_sec), 3)
        e_val = round(max(s_val + 0.15, end_sec), 3)
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO segments (
                    job_id, seq, start_sec, end_sec, speaker,
                    original_text, english_text, confidence,
                    uncertain, uncertainty_reason, edited, words_json
                ) VALUES (?, 99999, ?, ?, ?, ?, ?, NULL, 0, NULL, 1, '[]')
                """,
                (job_id, s_val, e_val, speaker, original_text, english_text),
            )
            seg_id = int(cur.lastrowid)
            self._resequence_segments(conn, job_id)
            conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            row = conn.execute("SELECT * FROM segments WHERE id = ?", (seg_id,)).fetchone()
            return self._row_to_segment(row)

    def delete_segment(self, job_id: str, segment_id: int) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM segments WHERE id = ? AND job_id = ?",
                (segment_id, job_id),
            )
            if cur.rowcount == 0:
                return False
            self._resequence_segments(conn, job_id)
            conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            return True

    def split_segment(
        self,
        job_id: str,
        segment_id: int,
        split_at_sec: float | None = None,
    ) -> list[SegmentModel] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM segments WHERE id = ? AND job_id = ?",
                (segment_id, job_id),
            ).fetchone()
            if row is None:
                return None

            s_time = float(row["start_sec"])
            e_time = float(row["end_sec"])
            if e_time - s_time < 0.35:
                raise ValueError("Caption is too short to split (< 0.35s).")

            mid = (
                split_at_sec
                if (split_at_sec is not None and s_time + 0.15 < split_at_sec < e_time - 0.15)
                else (s_time + e_time) / 2.0
            )
            mid = round(mid, 3)
            ratio = (mid - s_time) / max(0.01, e_time - s_time)

            def _split_text(txt: str) -> tuple[str, str]:
                words = txt.split()
                if len(words) < 2:
                    return txt, ""
                cut = max(1, min(len(words) - 1, int(round(len(words) * ratio))))
                return " ".join(words[:cut]), " ".join(words[cut:])

            orig_a, orig_b = _split_text(str(row["original_text"]))
            en_a, en_b = _split_text(str(row["english_text"]))

            conn.execute(
                """
                UPDATE segments
                SET end_sec = ?, original_text = ?, english_text = ?, edited = 1, words_json = '[]'
                WHERE id = ?
                """,
                (round(max(s_time + 0.1, mid - 0.02), 3), orig_a, en_a, segment_id),
            )
            conn.execute(
                """
                INSERT INTO segments (
                    job_id, seq, start_sec, end_sec, speaker,
                    original_text, english_text, confidence,
                    uncertain, uncertainty_reason, edited, words_json
                ) VALUES (?, 99999, ?, ?, ?, ?, ?, ?, 0, NULL, 1, '[]')
                """,
                (
                    job_id,
                    mid,
                    e_time,
                    row["speaker"],
                    orig_b,
                    en_b,
                    row["confidence"],
                ),
            )
            self._resequence_segments(conn, job_id)
            conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            all_rows = conn.execute(
                "SELECT * FROM segments WHERE job_id = ? ORDER BY seq ASC",
                (job_id,),
            ).fetchall()
            return [self._row_to_segment(r) for r in all_rows]

    def merge_segments(
        self,
        job_id: str,
        first_id: int,
        second_id: int,
    ) -> list[SegmentModel] | None:
        if first_id == second_id:
            raise ValueError("Select two different captions to merge.")
        with self._lock, self._connect() as conn:
            r1 = conn.execute(
                "SELECT * FROM segments WHERE id = ? AND job_id = ?",
                (first_id, job_id),
            ).fetchone()
            r2 = conn.execute(
                "SELECT * FROM segments WHERE id = ? AND job_id = ?",
                (second_id, job_id),
            ).fetchone()
            if r1 is None or r2 is None:
                return None

            first, second = (r1, r2) if float(r1["start_sec"]) <= float(r2["start_sec"]) else (r2, r1)
            merged_orig = f"{first['original_text']} {second['original_text']}".strip()
            merged_en = f"{first['english_text']} {second['english_text']}".strip()
            w1 = json.loads(first["words_json"] or "[]")
            w2 = json.loads(second["words_json"] or "[]")
            merged_words = json.dumps(w1 + w2, ensure_ascii=False)

            conn.execute(
                """
                UPDATE segments
                SET start_sec = ?, end_sec = ?, original_text = ?, english_text = ?,
                    edited = 1, uncertain = 0, uncertainty_reason = NULL, words_json = ?
                WHERE id = ?
                """,
                (
                    float(first["start_sec"]),
                    max(float(first["end_sec"]), float(second["end_sec"])),
                    merged_orig,
                    merged_en,
                    merged_words,
                    first["id"],
                ),
            )
            conn.execute("DELETE FROM segments WHERE id = ?", (second["id"],))
            self._resequence_segments(conn, job_id)
            conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            all_rows = conn.execute(
                "SELECT * FROM segments WHERE job_id = ? ORDER BY seq ASC",
                (job_id,),
            ).fetchall()
            return [self._row_to_segment(r) for r in all_rows]

    def find_replace_segments(
        self,
        job_id: str,
        *,
        find_text: str,
        replace_text: str,
        track: str = "english",
        case_sensitive: bool = False,
    ) -> tuple[int, list[SegmentModel]]:
        flags = 0 if case_sensitive else re.IGNORECASE
        pattern = re.compile(re.escape(find_text), flags)
        changed = 0
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM segments WHERE job_id = ? ORDER BY seq ASC",
                (job_id,),
            ).fetchall()
            for r in rows:
                orig = str(r["original_text"])
                en = str(r["english_text"])
                new_orig = pattern.sub(replace_text, orig) if track in {"original", "both"} else orig
                new_en = pattern.sub(replace_text, en) if track in {"english", "both"} else en
                if new_orig != orig or new_en != en:
                    changed += 1
                    conn.execute(
                        """
                        UPDATE segments
                        SET original_text = ?, english_text = ?, edited = 1
                        WHERE id = ?
                        """,
                        (strip_bidi_controls(new_orig), strip_bidi_controls(new_en), r["id"]),
                    )
            if changed > 0:
                conn.execute("UPDATE jobs SET updated_at = ? WHERE id = ?", (utc_now_iso(), job_id))
            fresh = conn.execute(
                "SELECT * FROM segments WHERE job_id = ? ORDER BY seq ASC",
                (job_id,),
            ).fetchall()
            return changed, [self._row_to_segment(r) for r in fresh]

    def get_job_row(self, job_id: str) -> dict[str, Any] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            return dict(row) if row is not None else None

    def get_job_summary(self, job_id: str) -> JobSummary | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT j.*,
                       (SELECT COUNT(*) FROM segments s WHERE s.job_id = j.id) AS segment_count,
                       (SELECT COUNT(*) FROM segments s WHERE s.job_id = j.id AND s.uncertain = 1) AS uncertain_count,
                       (SELECT COUNT(*) FROM exports e WHERE e.job_id = j.id AND e.status = 'completed') AS export_count
                FROM jobs j
                WHERE j.id = ?
                """,
                (job_id,),
            ).fetchone()
            if row is None:
                return None
            return self._row_to_summary(row)

    def list_jobs(self, query: str | None = None, limit: int = 100) -> list[JobSummary]:
        with self._lock, self._connect() as conn:
            if query and query.strip():
                like = f"%{query.strip()}%"
                rows = conn.execute(
                    """
                    SELECT DISTINCT j.*,
                           (SELECT COUNT(*) FROM segments s2 WHERE s2.job_id = j.id) AS segment_count,
                           (SELECT COUNT(*) FROM segments s3 WHERE s3.job_id = j.id AND s3.uncertain = 1) AS uncertain_count,
                           (SELECT COUNT(*) FROM exports e WHERE e.job_id = j.id AND e.status = 'completed') AS export_count
                    FROM jobs j
                    LEFT JOIN segments s ON s.job_id = j.id
                    WHERE j.filename LIKE ?
                       OR COALESCE(j.detected_language, '') LIKE ?
                       OR COALESCE(s.original_text, '') LIKE ?
                       OR COALESCE(s.english_text, '') LIKE ?
                    ORDER BY j.created_at DESC
                    LIMIT ?
                    """,
                    (like, like, like, like, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT j.*,
                           (SELECT COUNT(*) FROM segments s WHERE s.job_id = j.id) AS segment_count,
                           (SELECT COUNT(*) FROM segments s2 WHERE s2.job_id = j.id AND s2.uncertain = 1) AS uncertain_count,
                           (SELECT COUNT(*) FROM exports e WHERE e.job_id = j.id AND e.status = 'completed') AS export_count
                    FROM jobs j
                    ORDER BY j.created_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
            return [self._row_to_summary(row) for row in rows]

    def get_job_detail(self, job_id: str, segment_query: str | None = None) -> JobDetail | None:
        raw_row = self.get_job_row(job_id)
        summary = self.get_job_summary(job_id)
        if summary is None or raw_row is None:
            return None
        segments = self.get_segments(job_id, query=segment_query)
        exports = self.list_exports(job_id=job_id)

        style = CaptionStyle()
        if raw_row.get("style_json"):
            try:
                style = CaptionStyle.model_validate_json(str(raw_row["style_json"]))
            except Exception:
                style = CaptionStyle()

        return JobDetail(
            **summary.model_dump(),
            media_url=f"/api/jobs/{job_id}/media",
            style=style,
            segments=segments,
            exports=exports,
        )

    def get_segments(self, job_id: str, query: str | None = None) -> list[SegmentModel]:
        with self._lock, self._connect() as conn:
            if query and query.strip():
                like = f"%{query.strip()}%"
                rows = conn.execute(
                    """
                    SELECT * FROM segments
                    WHERE job_id = ?
                      AND (original_text LIKE ? OR english_text LIKE ? OR COALESCE(speaker, '') LIKE ?)
                    ORDER BY seq ASC
                    """,
                    (job_id, like, like, like),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM segments WHERE job_id = ? ORDER BY seq ASC",
                    (job_id,),
                ).fetchall()
            return [self._row_to_segment(row) for row in rows]

    def delete_job(self, job_id: str) -> str | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT stored_path FROM jobs WHERE id = ?",
                (job_id,),
            ).fetchone()
            if row is None:
                return None
            stored_path = str(row["stored_path"])
            conn.execute("DELETE FROM jobs WHERE id = ?", (job_id,))
            return stored_path

    # --- Export Queue CRUD ---

    def create_export(
        self,
        *,
        export_id: str,
        job_id: str,
        output_path: Path,
        resolution: str,
        encoder_requested: str,
        caption_mode: str,
        burn_in: bool,
        soft_subtitles: bool,
        style_json: str,
    ) -> dict[str, Any]:
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO exports (
                    id, job_id, status, progress, stage_message,
                    resolution, encoder_requested, encoder_used,
                    caption_mode, burn_in, soft_subtitles,
                    output_path, file_size_bytes, style_json,
                    created_at, updated_at
                ) VALUES (?, ?, 'queued', 0, 'Queued for MP4 rendering', ?, ?, '', ?, ?, ?, ?, 0, ?, ?, ?)
                """,
                (
                    export_id,
                    job_id,
                    resolution,
                    encoder_requested,
                    caption_mode,
                    1 if burn_in else 0,
                    1 if soft_subtitles else 0,
                    str(output_path),
                    style_json,
                    now,
                    now,
                ),
            )
        rec = self.get_export(export_id)
        assert rec is not None
        return rec.model_dump()

    def update_export(self, export_id: str, **fields: Any) -> None:
        allowed = {
            "status",
            "progress",
            "stage_message",
            "encoder_used",
            "file_size_bytes",
            "duration_sec",
            "error_message",
        }
        filtered = {k: v for k, v in fields.items() if k in allowed}
        if not filtered:
            return
        filtered["updated_at"] = utc_now_iso()
        assignments = ", ".join(f"{col} = ?" for col in filtered)
        values = list(filtered.values()) + [export_id]
        with self._lock, self._connect() as conn:
            conn.execute(f"UPDATE exports SET {assignments} WHERE id = ?", values)

    def get_export(self, export_id: str) -> ExportRecord | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT e.*, j.filename AS job_filename
                FROM exports e
                LEFT JOIN jobs j ON j.id = e.job_id
                WHERE e.id = ?
                """,
                (export_id,),
            ).fetchone()
            return self._row_to_export(row) if row is not None else None

    def get_export_row(self, export_id: str) -> dict[str, Any] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM exports WHERE id = ?", (export_id,)).fetchone()
            return dict(row) if row is not None else None

    def list_exports(self, job_id: str | None = None, limit: int = 80) -> list[ExportRecord]:
        with self._lock, self._connect() as conn:
            if job_id:
                rows = conn.execute(
                    """
                    SELECT e.*, j.filename AS job_filename
                    FROM exports e
                    LEFT JOIN jobs j ON j.id = e.job_id
                    WHERE e.job_id = ?
                    ORDER BY e.created_at DESC
                    LIMIT ?
                    """,
                    (job_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT e.*, j.filename AS job_filename
                    FROM exports e
                    LEFT JOIN jobs j ON j.id = e.job_id
                    ORDER BY e.created_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
            return [self._row_to_export(r) for r in rows]

    def delete_export(self, export_id: str) -> str | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT output_path FROM exports WHERE id = ?", (export_id,)).fetchone()
            if row is None:
                return None
            out_path = str(row["output_path"])
            conn.execute("DELETE FROM exports WHERE id = ?", (export_id,))
            return out_path

    # --- Custom Style Presets CRUD ---

    def list_all_presets(self) -> list[StylePresetItem]:
        presets = list(BUILTIN_PRESETS)
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM custom_presets ORDER BY created_at DESC"
            ).fetchall()
            for r in rows:
                try:
                    style = CaptionStyle.model_validate_json(str(r["style_json"]))
                    presets.append(
                        StylePresetItem(
                            id=str(r["id"]),
                            name=str(r["name"]),
                            category=str(r["category"]),
                            description=str(r["description"]),
                            builtin=False,
                            style=style,
                        )
                    )
                except Exception:
                    continue
        return presets

    def create_custom_preset(
        self,
        *,
        name: str,
        category: str,
        description: str,
        style: CaptionStyle,
    ) -> StylePresetItem:
        pid = f"custom_{uuid.uuid4().hex[:10]}"
        style_copy = style.model_copy(update={"preset_id": pid})
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO custom_presets (id, name, category, description, style_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (pid, name.strip(), category.strip() or "Custom", description.strip(), style_copy.model_dump_json(), utc_now_iso()),
            )
        return StylePresetItem(
            id=pid,
            name=name.strip(),
            category=category.strip() or "Custom",
            description=description.strip(),
            builtin=False,
            style=style_copy,
        )

    def delete_custom_preset(self, preset_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM custom_presets WHERE id = ?", (preset_id,))
            return cur.rowcount > 0

    # --- Glossary CRUD ---

    def list_glossary(self) -> list[GlossaryEntryModel]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT * FROM glossary_entries ORDER BY id ASC").fetchall()
            return [
                GlossaryEntryModel(
                    id=int(r["id"]),
                    source_term=str(r["source_term"]),
                    target_term=str(r["target_term"]),
                    source_lang=str(r["source_lang"]),
                    target_lang=str(r["target_lang"]),
                    aliases=str(r["aliases"] or ""),
                )
                for r in rows
            ]

    def add_glossary_entry(
        self,
        *,
        source_term: str,
        target_term: str,
        source_lang: str,
        target_lang: str,
        aliases: str,
    ) -> GlossaryEntryModel:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO glossary_entries (source_term, target_term, source_lang, target_lang, aliases)
                VALUES (?, ?, ?, ?, ?)
                """,
                (source_term.strip(), target_term.strip(), source_lang.strip(), target_lang.strip(), aliases.strip()),
            )
            eid = int(cur.lastrowid)
        return GlossaryEntryModel(
            id=eid,
            source_term=source_term.strip(),
            target_term=target_term.strip(),
            source_lang=source_lang.strip(),
            target_lang=target_lang.strip(),
            aliases=aliases.strip(),
        )

    def delete_glossary_entry(self, entry_id: int) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM glossary_entries WHERE id = ?", (entry_id,))
            return cur.rowcount > 0

    # --- Row mappers ---

    def _row_to_summary(self, row: sqlite3.Row) -> JobSummary:
        effective_lang = row["detected_language"] or (
            None if row["source_language"] == "auto" else row["source_language"]
        )
        tgt_lang = str(row["target_language"] or "en")
        return JobSummary(
            id=row["id"],
            filename=row["filename"],
            media_kind="video" if row["media_kind"] == "video" else "audio",
            file_size_bytes=int(row["file_size_bytes"]),
            duration_sec=float(row["duration_sec"]) if row["duration_sec"] is not None else None,
            video_width=int(row["video_width"]) if row["video_width"] is not None else None,
            video_height=int(row["video_height"]) if row["video_height"] is not None else None,
            video_fps=float(row["video_fps"]) if row["video_fps"] is not None else None,
            status=JobStatus(row["status"]),
            stage_message=row["stage_message"],
            progress=int(row["progress"]),
            asr_provider=row["asr_provider"],
            translation_provider=row["translation_provider"],
            translation_model=str(row["translation_model"] or "nllb-200-600m-int8"),
            whisper_model=row["whisper_model"],
            source_language=row["source_language"],
            target_language=tgt_lang,
            detected_language=row["detected_language"],
            detected_language_probability=(
                float(row["detected_language_probability"])
                if row["detected_language_probability"] is not None
                else None
            ),
            is_rtl=is_rtl_language(effective_lang),
            target_is_rtl=is_rtl_language(tgt_lang),
            enable_diarization=bool(row["enable_diarization"]),
            chunk_count=int(row["chunk_count"]),
            segment_count=int(row["segment_count"]),
            uncertain_count=int(row["uncertain_count"]),
            export_count=int(row["export_count"]),
            error_message=row["error_message"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    def _row_to_segment(self, row: sqlite3.Row) -> SegmentModel:
        words: list[dict[str, Any]] = []
        raw_w = row["words_json"]
        if raw_w:
            try:
                parsed = json.loads(str(raw_w))
                if isinstance(parsed, list):
                    words = parsed
            except json.JSONDecodeError:
                words = []
        primary_txt = str(row["english_text"] or row["original_text"] or "")
        start_s = float(row["start_sec"])
        end_s = float(row["end_sec"])
        return SegmentModel(
            id=int(row["id"]),
            job_id=row["job_id"],
            seq=int(row["seq"]),
            start_sec=start_s,
            end_sec=end_s,
            speaker=row["speaker"],
            original_text=row["original_text"],
            english_text=row["english_text"],
            confidence=float(row["confidence"]) if row["confidence"] is not None else None,
            cps=compute_cps(primary_txt, start_s, end_s),
            uncertain=bool(row["uncertain"]),
            uncertainty_reason=row["uncertainty_reason"],
            edited=bool(row["edited"]),
            words=words,
        )

    def _row_to_export(self, row: sqlite3.Row) -> ExportRecord:
        out_path = Path(str(row["output_path"]))
        return ExportRecord(
            id=str(row["id"]),
            job_id=str(row["job_id"]),
            job_filename=str(row["job_filename"] or ""),
            status=row["status"],
            progress=int(row["progress"]),
            stage_message=str(row["stage_message"] or ""),
            resolution=str(row["resolution"] or "original"),
            encoder_requested=str(row["encoder_requested"] or "auto"),
            encoder_used=str(row["encoder_used"] or ""),
            caption_mode=str(row["caption_mode"] or "translated"),
            burn_in=bool(row["burn_in"]),
            soft_subtitles=bool(row["soft_subtitles"]),
            output_path=str(out_path),
            output_filename=out_path.name,
            download_url=f"/api/exports/{row['id']}/download",
            file_size_bytes=int(row["file_size_bytes"] or 0),
            duration_sec=float(row["duration_sec"]) if row["duration_sec"] is not None else None,
            error_message=row["error_message"],
            created_at=str(row["created_at"]),
            updated_at=str(row["updated_at"]),
        )
