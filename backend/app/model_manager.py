from __future__ import annotations

import hashlib
import json
import os
import shutil
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

import httpx

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

ModelKind = Literal["asr", "translation"]
ModelState = Literal["not_downloaded", "downloading", "ready", "corrupted", "error"]


@dataclass(frozen=True)
class ModelSpec:
    id: str
    short_id: str  # Whisper short name (e.g. "small") or translator id
    name: str
    kind: ModelKind
    repo_id: str
    size_mb: int
    ram_mb: int
    cpu_speed: str
    arabic_quality: str
    license: str
    recommended: bool
    supports_whisper_translate: bool
    required_files: tuple[str, ...]
    optional_files: tuple[str, ...] = ()
    min_model_bin_bytes: int = 10 * 1024 * 1024
    notes: str = ""


MODEL_REGISTRY: tuple[ModelSpec, ...] = (
    ModelSpec(
        id="whisper-tiny",
        short_id="tiny",
        name="Whisper Tiny (int8 CPU)",
        kind="asr",
        repo_id="Systran/faster-whisper-tiny",
        size_mb=75,
        ram_mb=320,
        cpu_speed="Very Fast (~0.2x RT)",
        arabic_quality="Basic (smoke tests only)",
        license="MIT",
        recommended=False,
        supports_whisper_translate=True,
        required_files=("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"),
        min_model_bin_bytes=30 * 1024 * 1024,
        notes="Ultra-fast English/smoke-test ASR; weak on Arabic dialects and South Asian scripts.",
    ),
    ModelSpec(
        id="whisper-base",
        short_id="base",
        name="Whisper Base (int8 CPU)",
        kind="asr",
        repo_id="Systran/faster-whisper-base",
        size_mb=141,
        ram_mb=460,
        cpu_speed="Fast (~0.35x RT)",
        arabic_quality="Light MSA",
        license="MIT",
        recommended=False,
        supports_whisper_translate=True,
        required_files=("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"),
        min_model_bin_bytes=60 * 1024 * 1024,
        notes="Lightweight CPU ASR for clean English and simple MSA clips.",
    ),
    ModelSpec(
        id="whisper-small",
        short_id="small",
        name="Whisper Small (int8 CPU)",
        kind="asr",
        repo_id="Systran/faster-whisper-small",
        size_mb=464,
        ram_mb=900,
        cpu_speed="Balanced (~0.7x RT)",
        arabic_quality="Good MSA / Light Dialects",
        license="MIT",
        recommended=False,
        supports_whisper_translate=True,
        required_files=("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"),
        min_model_bin_bytes=200 * 1024 * 1024,
        notes="Fast CPU default for clean Modern Standard Arabic and Urdu (explicit language); weaker on Egyptian dialect and Bengali script.",
    ),
    ModelSpec(
        id="whisper-medium",
        short_id="medium",
        name="Whisper Medium (int8 CPU)",
        kind="asr",
        repo_id="Systran/faster-whisper-medium",
        size_mb=1460,
        ram_mb=1950,
        cpu_speed="Moderate (~1.8x RT)",
        arabic_quality="Strong MSA & Dialects",
        license="MIT",
        recommended=False,
        supports_whisper_translate=True,
        required_files=("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"),
        min_model_bin_bytes=600 * 1024 * 1024,
        notes="Higher accuracy on MSA, Urdu, Persian, and Turkish; supports built-in Whisper translation.",
    ),
    ModelSpec(
        id="whisper-large-v3-turbo",
        short_id="large-v3-turbo",
        name="Whisper Large v3 Turbo (int8 CPU)",
        kind="asr",
        repo_id="mobiuslabsgmbh/faster-whisper-large-v3-turbo",
        size_mb=1547,
        ram_mb=2100,
        cpu_speed="Fast-Large (~1.3x RT)",
        arabic_quality="Best Local Arabic, Dialects, Urdu & Bengali",
        license="MIT",
        recommended=True,
        supports_whisper_translate=False,
        required_files=(
            "config.json",
            "model.bin",
            "preprocessor_config.json",
            "tokenizer.json",
            "vocabulary.json",
        ),
        min_model_bin_bytes=700 * 1024 * 1024,
        notes="Large-v3 128-mel encoder with 4-layer fast decoder. Best local accuracy for Arabic MSA/dialects, Urdu, and native Bengali script. Pair with NLLB-200 for English translation.",
    ),
    ModelSpec(
        id="nllb-200-600m-int8",
        short_id="nllb-200-600m-int8",
        name="NLLB-200 Distilled 600M (CTranslate2 int8)",
        kind="translation",
        repo_id="JustFrederik/nllb-200-distilled-600M-ct2-int8",
        size_mb=617,
        ram_mb=950,
        cpu_speed="Fast (~0.4s / segment)",
        arabic_quality="Strong MSA + Egyptian/Gulf/Levantine Dialects",
        license="CC-BY-NC-4.0",
        recommended=True,
        supports_whisper_translate=False,
        required_files=(
            "config.json",
            "model.bin",
            "sentencepiece.bpe.model",
            "shared_vocabulary.txt",
            "tokenizer.json",
            "tokenizer_config.json",
        ),
        optional_files=("special_tokens_map.json",),
        min_model_bin_bytes=400 * 1024 * 1024,
        notes="Recommended 100% local neural translator for 200 languages including dedicated MSA, Egyptian, Gulf, Levantine Arabic, Urdu, Persian, and Bengali -> English.",
    ),
    ModelSpec(
        id="nllb-200-1.3b-int8",
        short_id="nllb-200-1.3b-int8",
        name="NLLB-200 Distilled 1.3B (CTranslate2 int8)",
        kind="translation",
        repo_id="JustFrederik/nllb-200-distilled-1.3B-ct2-int8",
        size_mb=1341,
        ram_mb=1850,
        cpu_speed="Moderate (~0.9s / segment)",
        arabic_quality="Highest Local Nuance & Scholarly Fluency",
        license="CC-BY-NC-4.0",
        recommended=False,
        supports_whisper_translate=False,
        required_files=(
            "config.json",
            "model.bin",
            "sentencepiece.bpe.model",
            "shared_vocabulary.txt",
            "tokenizer.json",
            "tokenizer_config.json",
        ),
        optional_files=("special_tokens_map.json",),
        min_model_bin_bytes=900 * 1024 * 1024,
        notes="Higher-capacity offline NLLB-200 int8 neural translator for literary, historical, and dialect-heavy speech.",
    ),
)

MODEL_BY_ID: dict[str, ModelSpec] = {spec.id: spec for spec in MODEL_REGISTRY}
ASR_BY_SHORT_ID: dict[str, ModelSpec] = {
    spec.short_id: spec for spec in MODEL_REGISTRY if spec.kind == "asr"
}
TRANSLATION_BY_ID: dict[str, ModelSpec] = {
    spec.id: spec for spec in MODEL_REGISTRY if spec.kind == "translation"
}

MANIFEST_FILENAME = "bayan_manifest.json"


@dataclass
class DownloadProgress:
    state: ModelState = "not_downloaded"
    downloaded_bytes: int = 0
    total_bytes: int = 0
    percent: int = 0
    current_file: str = ""
    error: str | None = None
    updated_at: float = field(default_factory=time.time)


class LocalModelManager:
    """Manages local open-source CTranslate2 ASR & NLLB weights with integrity verification."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = models_dir
        self.models_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._progress: dict[str, DownloadProgress] = {}
        self._download_threads: dict[str, threading.Thread] = {}
        self._cancel_flags: dict[str, threading.Event] = {}

    def resolve_spec(self, model_key: str) -> ModelSpec:
        if model_key in MODEL_BY_ID:
            return MODEL_BY_ID[model_key]
        if model_key in ASR_BY_SHORT_ID:
            return ASR_BY_SHORT_ID[model_key]
        raise ValueError(f"Unknown model id: {model_key}")

    def model_dir(self, spec: ModelSpec) -> Path:
        return self.models_dir / spec.id

    def _find_hf_hub_snapshot(self, spec: ModelSpec) -> Path | None:
        """Check if HuggingFace cache already has a complete local snapshot so we avoid duplicate downloads."""
        hf_hub = Path.home() / ".cache" / "huggingface" / "hub"
        repo_folder = hf_hub / f"models--{spec.repo_id.replace('/', '--')}"
        snapshots_dir = repo_folder / "snapshots"
        if not snapshots_dir.exists():
            return None
        for snap in sorted(snapshots_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
            if snap.is_dir() and self._dir_integrity(spec, snap)[0] == "ready":
                return snap
        return None

    def _dir_integrity(
        self,
        spec: ModelSpec,
        target_dir: Path,
        *,
        verify_sha256: bool = False,
    ) -> tuple[ModelState, str | None, int]:
        """Inspect a candidate model folder for completeness and corruption."""
        if not target_dir.exists():
            return "not_downloaded", None, 0

        manifest_path = target_dir / MANIFEST_FILENAME
        manifest_files: dict[str, dict[str, Any]] = {}
        if manifest_path.exists():
            try:
                manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
                manifest_files = manifest_data.get("files") or {}
            except (OSError, json.JSONDecodeError):
                return "corrupted", "Model integrity manifest is unreadable or truncated.", 0

        # Check for leftover partial downloads indicating an interrupted transfer.
        part_files = list(target_dir.glob("*.part"))
        if part_files:
            return (
                "corrupted",
                f"Incomplete download detected ({part_files[0].name}). Click Download to repair.",
                0,
            )

        present_any = False
        missing: list[str] = []
        total_bytes = 0

        for rel_name in spec.required_files:
            fpath = target_dir / rel_name
            if not fpath.exists():
                missing.append(rel_name)
                continue
            present_any = True
            fsize = fpath.stat().st_size
            total_bytes += fsize
            if fsize == 0:
                return "corrupted", f"File '{rel_name}' is 0 bytes (corrupted).", total_bytes
            if rel_name == "model.bin" and fsize < spec.min_model_bin_bytes:
                return (
                    "corrupted",
                    f"Weights file 'model.bin' is too small ({fsize / (1024 * 1024):.1f} MB; expected >= {spec.min_model_bin_bytes // (1024 * 1024)} MB).",
                    total_bytes,
                )
            if rel_name.endswith(".json"):
                try:
                    json.loads(fpath.read_text(encoding="utf-8"))
                except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                    return "corrupted", f"Config file '{rel_name}' contains invalid JSON.", total_bytes

            recorded = manifest_files.get(rel_name)
            if recorded:
                expected_size = recorded.get("size")
                if isinstance(expected_size, int) and expected_size != fsize:
                    return (
                        "corrupted",
                        f"File '{rel_name}' size mismatch ({fsize} vs expected {expected_size} bytes).",
                        total_bytes,
                    )
                if verify_sha256 and recorded.get("sha256"):
                    actual_sha = self._sha256_file(fpath)
                    if actual_sha != recorded["sha256"]:
                        return (
                            "corrupted",
                            f"SHA-256 checksum mismatch on '{rel_name}'.",
                            total_bytes,
                        )

        if missing:
            if present_any:
                return "corrupted", f"Missing required model files: {', '.join(missing)}.", total_bytes
            return "not_downloaded", None, 0

        return "ready", None, total_bytes

    @staticmethod
    def _sha256_file(path: Path) -> str:
        h = hashlib.sha256()
        with path.open("rb") as fh:
            for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                h.update(chunk)
        return h.hexdigest()

    def get_ready_path(self, model_key: str) -> Path | None:
        spec = self.resolve_spec(model_key)
        local_dir = self.model_dir(spec)
        state, _, _ = self._dir_integrity(spec, local_dir)
        if state == "ready":
            return local_dir
        hf_snap = self._find_hf_hub_snapshot(spec)
        if hf_snap is not None:
            return hf_snap
        return None

    def get_model_status(self, model_key: str, *, verify_sha256: bool = False) -> dict[str, Any]:
        spec = self.resolve_spec(model_key)
        with self._lock:
            active_prog = self._progress.get(spec.id)

        if active_prog and active_prog.state == "downloading":
            return self._serialize_status(
                spec,
                state="downloading",
                local_path=None,
                disk_bytes=active_prog.downloaded_bytes,
                downloaded_bytes=active_prog.downloaded_bytes,
                total_bytes=active_prog.total_bytes,
                percent=active_prog.percent,
                current_file=active_prog.current_file,
                error=None,
            )

        local_dir = self.model_dir(spec)
        state, err, disk_bytes = self._dir_integrity(spec, local_dir, verify_sha256=verify_sha256)
        resolved_path: Path | None = local_dir if state == "ready" else None

        if state == "not_downloaded":
            hf_snap = self._find_hf_hub_snapshot(spec)
            if hf_snap is not None:
                state, err, disk_bytes = self._dir_integrity(spec, hf_snap)
                resolved_path = hf_snap

        if active_prog and active_prog.state == "error" and state != "ready":
            state = "error"
            err = active_prog.error

        return self._serialize_status(
            spec,
            state=state,
            local_path=str(resolved_path) if resolved_path else None,
            disk_bytes=disk_bytes,
            downloaded_bytes=disk_bytes if state == "ready" else 0,
            total_bytes=disk_bytes if state == "ready" else spec.size_mb * 1024 * 1024,
            percent=100 if state == "ready" else 0,
            current_file="",
            error=err,
        )

    def _serialize_status(
        self,
        spec: ModelSpec,
        *,
        state: ModelState,
        local_path: str | None,
        disk_bytes: int,
        downloaded_bytes: int,
        total_bytes: int,
        percent: int,
        current_file: str,
        error: str | None,
    ) -> dict[str, Any]:
        return {
            "id": spec.id,
            "short_id": spec.short_id,
            "name": spec.name,
            "kind": spec.kind,
            "repo_id": spec.repo_id,
            "size_mb": spec.size_mb,
            "ram_mb": spec.ram_mb,
            "cpu_speed": spec.cpu_speed,
            "arabic_quality": spec.arabic_quality,
            "license": spec.license,
            "recommended": spec.recommended,
            "supports_whisper_translate": spec.supports_whisper_translate,
            "notes": spec.notes,
            "state": state,
            "local_path": local_path,
            "disk_mb": round(disk_bytes / (1024 * 1024), 1),
            "downloaded_bytes": downloaded_bytes,
            "total_bytes": total_bytes,
            "percent": percent,
            "current_file": current_file,
            "error": error,
        }

    def list_models(self) -> list[dict[str, Any]]:
        return [self.get_model_status(spec.id) for spec in MODEL_REGISTRY]

    def start_download_async(self, model_key: str) -> dict[str, Any]:
        spec = self.resolve_spec(model_key)
        ready = self.get_ready_path(spec.id)
        if ready is not None:
            return self.get_model_status(spec.id)

        with self._lock:
            existing = self._download_threads.get(spec.id)
            if existing is not None and existing.is_alive():
                return self.get_model_status(spec.id)

            cancel_ev = threading.Event()
            self._cancel_flags[spec.id] = cancel_ev
            self._progress[spec.id] = DownloadProgress(
                state="downloading",
                downloaded_bytes=0,
                total_bytes=spec.size_mb * 1024 * 1024,
                percent=0,
                current_file="Preparing download...",
            )

            thread = threading.Thread(
                target=self._download_worker,
                args=(spec, cancel_ev, None),
                daemon=True,
                name=f"download-{spec.id}",
            )
            self._download_threads[spec.id] = thread
            thread.start()

        return self.get_model_status(spec.id)

    def ensure_model_ready_sync(
        self,
        model_key: str,
        *,
        offline_mode: bool,
        cancel_check: Callable[[], bool] | None = None,
        progress_callback: Callable[[int, str], None] | None = None,
    ) -> Path:
        """Return a verified local model directory, downloading first if allowed."""
        spec = self.resolve_spec(model_key)
        ready = self.get_ready_path(spec.id)
        if ready is not None:
            return ready

        # If a background download is already running for this model, wait for it.
        with self._lock:
            bg_thread = self._download_threads.get(spec.id)
        if bg_thread is not None and bg_thread.is_alive():
            while bg_thread.is_alive():
                if cancel_check and cancel_check():
                    raise RuntimeError("Job cancelled while waiting for model download.")
                status = self.get_model_status(spec.id)
                if progress_callback:
                    progress_callback(
                        int(status["percent"]),
                        f"Downloading {spec.name} ({status['percent']}%)...",
                    )
                time.sleep(0.35)
            ready_after = self.get_ready_path(spec.id)
            if ready_after is not None:
                return ready_after
            err = self.get_model_status(spec.id).get("error") or "Model download failed."
            raise RuntimeError(err)

        if offline_mode:
            raise RuntimeError(
                f"Local model '{spec.name}' is not downloaded yet and Strict Offline Mode is enabled. "
                "Open Model Manager to download it once (or switch to a cached model)."
            )

        cancel_ev = threading.Event()
        with self._lock:
            self._cancel_flags[spec.id] = cancel_ev
            self._progress[spec.id] = DownloadProgress(
                state="downloading",
                downloaded_bytes=0,
                total_bytes=spec.size_mb * 1024 * 1024,
                percent=0,
                current_file="Connecting to HuggingFace...",
            )

        def _combined_cancel() -> bool:
            if cancel_check and cancel_check():
                cancel_ev.set()
            return cancel_ev.is_set()

        self._download_worker(spec, cancel_ev, progress_callback, external_cancel=_combined_cancel)
        final_path = self.get_ready_path(spec.id)
        if final_path is None:
            err = self.get_model_status(spec.id).get("error") or "Model verification failed after download."
            raise RuntimeError(err)
        return final_path

    def _download_worker(
        self,
        spec: ModelSpec,
        cancel_ev: threading.Event,
        progress_callback: Callable[[int, str], None] | None,
        external_cancel: Callable[[], bool] | None = None,
    ) -> None:
        target_dir = self.model_dir(spec)
        target_dir.mkdir(parents=True, exist_ok=True)
        files_to_fetch = list(spec.required_files) + list(spec.optional_files)
        optional_set = set(spec.optional_files)

        def _is_cancelled() -> bool:
            return cancel_ev.is_set() or (external_cancel() if external_cancel else False)

        try:
            # Query exact remote file sizes first for accurate percentage reporting.
            remote_sizes: dict[str, int] = {}
            with httpx.Client(
                timeout=httpx.Timeout(60.0, connect=20.0),
                follow_redirects=True,
                headers={"User-Agent": "BayanStudio/2.0 (Local Offline Speech Studio)"},
            ) as client:
                try:
                    meta_resp = client.get(
                        f"https://huggingface.co/api/models/{spec.repo_id}",
                        params={"blobs": "true"},
                    )
                    if meta_resp.status_code == 200:
                        for sib in meta_resp.json().get("siblings") or []:
                            rname = sib.get("rfilename")
                            sz = sib.get("size")
                            if isinstance(rname, str) and isinstance(sz, int):
                                remote_sizes[rname] = sz
                except httpx.HTTPError:
                    pass

                total_expected = sum(
                    remote_sizes.get(fn, 0) for fn in files_to_fetch if fn in remote_sizes
                ) or (spec.size_mb * 1024 * 1024)

                manifest_entries: dict[str, dict[str, Any]] = {}
                downloaded_total = 0

                for rel_name in files_to_fetch:
                    if _is_cancelled():
                        raise RuntimeError("Download cancelled by user.")

                    dest_path = target_dir / rel_name
                    expected_sz = remote_sizes.get(rel_name)
                    if (
                        dest_path.exists()
                        and expected_sz is not None
                        and dest_path.stat().st_size == expected_sz
                        and expected_sz > 0
                    ):
                        downloaded_total += expected_sz
                        manifest_entries[rel_name] = {
                            "size": expected_sz,
                            "sha256": self._sha256_file(dest_path),
                        }
                        continue

                    url = f"https://huggingface.co/{spec.repo_id}/resolve/main/{rel_name}"
                    part_path = target_dir / f"{rel_name}.part"
                    part_path.unlink(missing_ok=True)

                    with client.stream("GET", url) as resp:
                        if resp.status_code == 404 and rel_name in optional_set:
                            continue
                        if resp.status_code >= 400:
                            raise RuntimeError(
                                f"Failed to download '{rel_name}' from {spec.repo_id} (HTTP {resp.status_code})."
                            )
                        hasher = hashlib.sha256()
                        file_written = 0
                        with part_path.open("wb") as out_fh:
                            for chunk in resp.iter_bytes(chunk_size=512 * 1024):
                                if _is_cancelled():
                                    out_fh.close()
                                    part_path.unlink(missing_ok=True)
                                    raise RuntimeError("Download cancelled by user.")
                                if not chunk:
                                    continue
                                out_fh.write(chunk)
                                hasher.update(chunk)
                                chunk_len = len(chunk)
                                file_written += chunk_len
                                downloaded_total += chunk_len
                                pct = min(99, int((downloaded_total / max(1, total_expected)) * 100))
                                with self._lock:
                                    self._progress[spec.id] = DownloadProgress(
                                        state="downloading",
                                        downloaded_bytes=downloaded_total,
                                        total_bytes=max(total_expected, downloaded_total),
                                        percent=pct,
                                        current_file=rel_name,
                                    )
                                if progress_callback:
                                    progress_callback(
                                        pct,
                                        f"Downloading {spec.name}: {rel_name} ({pct}%)...",
                                    )

                    os.replace(part_path, dest_path)
                    manifest_entries[rel_name] = {
                        "size": file_written,
                        "sha256": hasher.hexdigest(),
                    }

            manifest_payload = {
                "model_id": spec.id,
                "repo_id": spec.repo_id,
                "verified_at": int(time.time()),
                "files": manifest_entries,
            }
            (target_dir / MANIFEST_FILENAME).write_text(
                json.dumps(manifest_payload, indent=2),
                encoding="utf-8",
            )

            state, err, disk_bytes = self._dir_integrity(spec, target_dir)
            if state != "ready":
                raise RuntimeError(err or "Downloaded model failed integrity verification.")

            with self._lock:
                self._progress[spec.id] = DownloadProgress(
                    state="ready",
                    downloaded_bytes=disk_bytes,
                    total_bytes=disk_bytes,
                    percent=100,
                    current_file="",
                    error=None,
                )
        except Exception as exc:  # noqa: BLE001
            with self._lock:
                self._progress[spec.id] = DownloadProgress(
                    state="error",
                    downloaded_bytes=0,
                    total_bytes=spec.size_mb * 1024 * 1024,
                    percent=0,
                    current_file="",
                    error=str(exc),
                )
        finally:
            with self._lock:
                self._cancel_flags.pop(spec.id, None)
                self._download_threads.pop(spec.id, None)

    def delete_model(self, model_key: str) -> bool:
        spec = self.resolve_spec(model_key)
        with self._lock:
            ev = self._cancel_flags.get(spec.id)
            if ev is not None:
                ev.set()
            self._progress.pop(spec.id, None)

        deleted_any = False
        local_dir = self.model_dir(spec)
        if local_dir.exists():
            shutil.rmtree(local_dir, ignore_errors=True)
            deleted_any = True

        # Also clean HF cache folder for this exact repo if user explicitly clicked delete.
        hf_repo_dir = (
            Path.home()
            / ".cache"
            / "huggingface"
            / "hub"
            / f"models--{spec.repo_id.replace('/', '--')}"
        )
        if hf_repo_dir.exists():
            shutil.rmtree(hf_repo_dir, ignore_errors=True)
            deleted_any = True

        return deleted_any

    def get_best_cached_asr_short_id(self) -> str:
        """Pick the highest-accuracy locally cached ASR model, defaulting to small."""
        for preferred in ("large-v3-turbo", "medium", "small", "base", "tiny"):
            if self.get_ready_path(preferred) is not None:
                return preferred
        return "small"
