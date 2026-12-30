"""Constant-power stereo pan."""

from __future__ import annotations

import numpy as np

from .audio import as_stereo, finite


def pan(audio, position: float = 0.0) -> np.ndarray:
    """`position` is -1 (left) to +1 (right). 0 keeps equal power."""
    audio = as_stereo(audio)
    position = float(np.clip(position, -1.0, 1.0))
    angle = (position + 1.0) * 0.25 * np.pi
    left = np.cos(angle)
    right = np.sin(angle)
    out = np.empty_like(audio)
    mono = audio.mean(axis=1)
    # Keep some of the original stereo image so a hard pan is not a fold-down only.
    out[:, 0] = audio[:, 0] * left * np.sqrt(2) * 0.5 + mono * left
    out[:, 1] = audio[:, 1] * right * np.sqrt(2) * 0.5 + mono * right
    peak = float(np.max(np.abs(out))) if out.size else 0.0
    src_peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > 1e-9 and src_peak > 1e-9:
        out *= np.float32(src_peak / peak)
    return finite(out)
