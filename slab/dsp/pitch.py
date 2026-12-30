"""Pitch shift that keeps duration: resample, then stretch back."""

from __future__ import annotations

import numpy as np

from .audio import as_stereo, match_length, resample_length
from .tempo import time_stretch


def pitch_shift(audio, semitones: float) -> np.ndarray:
    """Move pitch by `semitones` while keeping the original length."""
    audio = as_stereo(audio)
    if abs(semitones) < 1e-6 or len(audio) < 32:
        return audio
    factor = float(2 ** (semitones / 12.0))
    # Higher pitch: fewer samples, then stretch back to the original length.
    shifted_len = max(1, int(round(len(audio) / factor)))
    shifted = resample_length(audio, shifted_len)
    ratio = len(audio) / max(1, len(shifted))
    restored = time_stretch(shifted, ratio)
    return match_length(restored, len(audio))
