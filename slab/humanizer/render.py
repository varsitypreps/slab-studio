"""Render one stem through the humanizer. Other stems are not touched here."""

from __future__ import annotations

import numpy as np

from ..dsp.audio import as_stereo, finite, match_length
from .groove import apply_groove, apply_timing
from .presets import resolve
from .tone import apply_dynamics, apply_pitch, apply_transients, level_match


def humanize(audio, settings: dict | None, bpm=None, reference=None) -> np.ndarray:
    audio = as_stereo(audio)
    params = resolve(settings)
    if params["bypass"] or len(audio) == 0:
        return audio
    rng = np.random.default_rng(int(params["seed"]))
    wet = apply_groove(audio, reference, bpm or 72, params["groove"])
    wet = apply_timing(wet, bpm or 72, params["timing_ms"], rng)
    wet = apply_pitch(wet, params["drift_cents"], params["vibrato_cents"], params["vibrato_hz"], rng)
    wet = apply_dynamics(wet, params["dynamics"], rng)
    wet = apply_transients(wet, params["attack"], params["sustain"])
    wet = match_length(wet, len(audio))
    wet = level_match(wet, audio)
    mix = float(np.clip(params["wet"], 0.0, 1.0))
    out = audio * np.float32(1.0 - mix) + wet * np.float32(mix)
    return finite(match_length(out, len(audio)))
