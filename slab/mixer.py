"""Stem mixer: per-stem volume, pan, mute, solo, and an effects chain, plus master."""

from __future__ import annotations

import numpy as np

from .dsp.audio import as_stereo, finite, match_length, peak_limit
from .dsp.chain import apply_chain
from .dsp.pan import pan


def mix_stems(stems: dict, channels: dict | None = None, master: float = 1.0) -> dict:
    """Mix named stems.

    `channels` maps stem name to {volume, pan, mute, solo, effects}.
    Returns the mix and per-stem peak meters.
    """
    channels = channels or {}
    prepared = {}
    length = 0
    for name, audio in stems.items():
        stereo = as_stereo(audio)
        length = max(length, len(stereo))
        prepared[name] = stereo
    solo = any(bool((channels.get(name) or {}).get("solo")) for name in prepared)
    processed = {}
    for name, audio in prepared.items():
        ch = channels.get(name) or {}
        audio = match_length(audio, length)
        audio = apply_chain(audio, ch.get("effects") or [])
        audio = pan(audio, float(ch.get("pan", 0.0)))
        processed[name] = audio
        length = max(length, len(audio))
    mix = np.zeros((length, 2), dtype=np.float32)
    meters = {}
    rendered = {}
    for name, audio in processed.items():
        ch = channels.get(name) or {}
        audio = match_length(audio, length)
        volume = float(ch.get("volume", 1.0))
        muted = bool(ch.get("mute")) or (solo and not ch.get("solo"))
        if muted:
            audio = np.zeros_like(audio)
        else:
            audio = audio * np.float32(volume)
        rendered[name] = finite(audio)
        peak = float(np.max(np.abs(audio))) if audio.size else 0.0
        meters[name] = round(peak, 6)
        mix += audio
    mix = peak_limit(mix * np.float32(master), 0.99)
    meters["master"] = round(float(np.max(np.abs(mix))) if mix.size else 0.0, 6)
    return {"mix": mix, "stems": rendered, "meters": meters}
