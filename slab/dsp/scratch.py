"""Turntable scratch: short forward/back passes over a slice."""

from __future__ import annotations

import numpy as np

from .audio import RATE, as_stereo, finite, match_length


def scratch(audio, rate: int = RATE, cycles: int = 4, width: float = 0.18) -> np.ndarray:
    """Scratch the opening of the clip and keep the original length."""
    audio = as_stereo(audio)
    cycles = max(1, int(cycles))
    span = min(len(audio), max(32, int(round(width * rate))))
    if span < 8:
        return audio
    src = audio[:span]
    t = np.linspace(0.0, cycles * 2 * np.pi, span, endpoint=False)
    # Hand moves the record back and forth; a little chirp keeps it playable.
    pos = (0.5 + 0.5 * np.sin(t)) * (span - 1)
    left = np.interp(pos, np.arange(span), src[:, 0])
    right = np.interp(pos, np.arange(span), src[:, 1])
    scratched = finite(np.stack([left, right], axis=1))
    out = audio.copy()
    out[:span] = scratched
    return match_length(out, len(audio))
