"""Private local reference library. Lives outside the git repo and is never uploaded."""

from __future__ import annotations

import json
import os
import shutil
import time
import uuid
from pathlib import Path

AUDIO_SUFFIXES = {".wav", ".flac", ".aiff", ".aif", ".mp3", ".m4a", ".ogg", ".opus"}


def library_root() -> Path:
    override = os.environ.get("SLAB_LIBRARY_DIR")
    if override:
        return Path(override).expanduser()
    return Path.home() / "Library" / "Application Support" / "SLAB Studio" / "reference-library"


def _index_path(root: Path) -> Path:
    return root / "index.json"


def _load(root: Path) -> dict:
    path = _index_path(root)
    if not path.is_file():
        return {"version": 1, "songs": []}
    return json.loads(path.read_text(encoding="utf-8"))


def _save(root: Path, data: dict) -> None:
    root.mkdir(parents=True, exist_ok=True)
    tmp = _index_path(root).with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(_index_path(root))


def browse(root: Path | None = None) -> dict:
    root = Path(root) if root else library_root()
    data = _load(root)
    data["root"] = str(root)
    data["private"] = True
    return data


def import_song(
    source,
    title: str = "",
    bpm=None,
    key: str = "",
    genre: str = "",
    rights: str = "owned",
    stems: list | None = None,
    root: Path | None = None,
) -> dict:
    """Copy a song (and optional stems) into the private library."""
    source = Path(source).expanduser().resolve()
    if not source.is_file():
        raise FileNotFoundError(f"No audio file at {source}")
    if source.suffix.lower() not in AUDIO_SUFFIXES:
        raise ValueError("Import WAV, FLAC, AIFF, MP3, M4A, OGG, or Opus")
    if rights not in {"owned", "licensed", "unknown"}:
        raise ValueError("rights must be owned, licensed, or unknown")
    root = Path(root) if root else library_root()
    song_id = uuid.uuid4().hex[:12]
    folder = root / "songs" / song_id
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"mix{source.suffix.lower()}"
    shutil.copy2(source, dest)
    stored_stems = []
    for stem in stems or []:
        stem_path = Path(stem).expanduser().resolve()
        if not stem_path.is_file():
            raise FileNotFoundError(f"No stem at {stem_path}")
        target = folder / "stems" / stem_path.name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(stem_path, target)
        stored_stems.append({"name": stem_path.stem, "file": str(target.relative_to(root))})
    record = {
        "id": song_id,
        "title": title or source.stem,
        "bpm": bpm,
        "key": key,
        "genre": genre,
        "rights": rights,
        "mix": str(dest.relative_to(root)),
        "stems": stored_stems,
        "imported_at": int(time.time()),
        "lora_ready": rights == "owned",
        "notes": "Local only. Future LoRA training may read owned songs; Phase 1 does not train.",
    }
    data = _load(root)
    data["songs"].append(record)
    _save(root, data)
    return record
