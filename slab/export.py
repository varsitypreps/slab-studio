"""Logic Pro export: 24-bit 48 kHz WAV stems and mix, time-aligned from bar 1."""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import soundfile as sf

from .dsp.audio import RATE, as_stereo, match_length
from .mixer import mix_stems

WAV24 = {"format": "WAV", "subtype": "PCM_24"}


def safe_token(text: str, fallback: str = "song") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._+-]+", "-", (text or "").strip())
    cleaned = cleaned.strip("-._") or fallback
    return cleaned[:80]


def export_name(title: str, bpm, key: str, part: str) -> str:
    tempo = "unknownbpm" if bpm in (None, "", 0) else f"{int(round(float(bpm)))}bpm"
    key_token = safe_token(str(key or "unknownkey"), "unknownkey")
    return f"{safe_token(title)}_{tempo}_{key_token}_{safe_token(part, 'mix')}.wav"


def write_wav24(path: Path, audio, rate: int = RATE) -> dict:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    stereo = as_stereo(audio)
    if rate != RATE:
        raise ValueError("SLAB Logic export is 48 kHz")
    peak = float(np.max(np.abs(stereo))) if stereo.size else 0.0
    if peak > 1.0:
        stereo = stereo / np.float32(peak)
    sf.write(str(path), stereo, RATE, **WAV24)
    info = sf.info(str(path))
    return {
        "file": str(path),
        "samples": int(info.frames),
        "rate": int(info.samplerate),
        "channels": int(info.channels),
        "subtype": info.subtype,
    }


def align_from_bar_one(stems: dict) -> dict:
    length = max((len(as_stereo(audio)) for audio in stems.values()), default=0)
    return {name: match_length(as_stereo(audio), length) for name, audio in stems.items()}


def read_audio(path: Path):
    audio, rate = sf.read(str(path), dtype="float32", always_2d=True)
    audio = as_stereo(audio)
    if rate != RATE:
        # Logic export stays 48 kHz; resample with linear interpolation.
        from .dsp.audio import resample_length

        samples = int(round(len(audio) * RATE / rate))
        audio = resample_length(audio, samples)
    return audio


def export_logic(stems: dict, destination, title: str, bpm=None, key: str = "", channels=None, master: float = 1.0, midi_src=None) -> dict:
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    aligned = align_from_bar_one(stems)
    mixed = mix_stems(aligned, channels, master)
    written = []
    for name, audio in mixed["stems"].items():
        path = destination / export_name(title, bpm, key, name)
        written.append(write_wav24(path, audio))
    mix_path = destination / export_name(title, bpm, key, "mix")
    written.append(write_wav24(mix_path, mixed["mix"]))
    midi_path = None
    if midi_src:
        midi_src = Path(midi_src)
        if midi_src.is_file():
            midi_path = destination / export_name(title, bpm, key, "score").replace(".wav", ".mid")
            midi_path.write_bytes(midi_src.read_bytes())
    manifest = {
        "title": title,
        "bpm": bpm,
        "key": key,
        "rate": RATE,
        "bit_depth": 24,
        "aligned_from": "bar 1",
        "files": [item["file"] for item in written],
        "midi": str(midi_path) if midi_path else None,
        "meters": mixed["meters"],
        "note": "Upstream library stems are stored as Opus. This export decodes them to lossless 24-bit WAV for Logic.",
    }
    (destination / "slab-export.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest
