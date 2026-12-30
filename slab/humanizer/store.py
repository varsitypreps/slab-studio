"""User presets stay in Application Support, never in git."""

from __future__ import annotations

import json
import os
from pathlib import Path

from .presets import CONTROLS, PRESETS, resolve


def preset_path() -> Path:
    override = os.environ.get("SLAB_HUMANIZER_PRESETS")
    if override:
        return Path(override)
    home = Path(os.environ.get("HOME") or os.environ.get("USERPROFILE") or ".")
    return home / "Library/Application Support/SLAB Studio/humanizer-presets.json"


def load_user_presets() -> dict:
    path = preset_path()
    if not path.is_file():
        return {"presets": {}}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        return {"presets": {}}
    data.setdefault("presets", {})
    return data


def save_user_preset(name: str, settings: dict) -> dict:
    name = (name or "").strip()
    if not name:
        raise ValueError("Name the preset")
    data = load_user_presets()
    kept = {key: settings.get(key) for key in CONTROLS if key in settings}
    kept["preset"] = settings.get("preset") or "generic"
    kept["mode"] = settings.get("mode") or "poly"
    data["presets"][name] = kept
    path = preset_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return {"name": name, "preset": kept, "path": str(path)}


def apply_user_preset(name: str) -> dict:
    data = load_user_presets()
    saved = data["presets"].get(name)
    if not saved:
        raise ValueError(f"No user preset named {name}")
    resolved = resolve(saved)
    resolved["user_preset"] = name
    return resolved


def catalog() -> dict:
    return {"factory": PRESETS, "user": load_user_presets()["presets"]}
