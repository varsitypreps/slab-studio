"""Soft saturation for a little candy-paint grit."""

from __future__ import annotations

import numpy as np

from .audio import as_stereo, finite, peak_limit


def saturate(audio, drive: float = 1.8) -> np.ndarray:
    audio = as_stereo(audio)
    drive = max(0.1, float(drive))
    driven = np.tanh(audio * drive) / np.tanh(drive)
    return peak_limit(finite(driven), 0.99)
