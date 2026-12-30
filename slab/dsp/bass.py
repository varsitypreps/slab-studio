"""Bass enhancement with a low shelf. SciPy is BSD-licensed."""

from __future__ import annotations

import numpy as np
from scipy.signal import butter, sosfilt

from .audio import RATE, as_stereo, finite, peak_limit


def bass_enhance(audio, rate: int = RATE, gain_db: float = 4.0, cutoff: float = 120.0) -> np.ndarray:
    audio = as_stereo(audio)
    if len(audio) < 16:
        return audio
    gain = 10 ** (float(gain_db) / 20.0)
    sos = butter(2, min(cutoff, rate * 0.45), btype="low", fs=rate, output="sos")
    low = np.stack([sosfilt(sos, audio[:, 0]), sosfilt(sos, audio[:, 1])], axis=1).astype(np.float32)
    out = audio + low * np.float32(gain - 1.0)
    return peak_limit(finite(out), 0.99)
