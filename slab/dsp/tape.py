"""Tape stop and spin-up: playback rate ramps while pitch follows."""

from __future__ import annotations

import numpy as np

from .audio import RATE, as_stereo, finite, match_length, resample_length


def _ramp(audio: np.ndarray, rate: int, seconds: float, start_speed: float, end_speed: float) -> np.ndarray:
    audio = as_stereo(audio)
    seconds = max(0.05, float(seconds))
    n = min(len(audio), max(1, int(round(seconds * rate))))
    head, tail = audio[:n], audio[n:]
    speeds = np.linspace(start_speed, end_speed, len(head), dtype=np.float32)
    # Integrate 1/speed to walk the source as the platter changes rate.
    step = 1.0 / np.maximum(speeds, 0.05)
    positions = np.cumsum(step)
    positions = positions / positions[-1] * (len(head) - 1)
    idx = np.clip(positions, 0, len(head) - 1)
    left = np.interp(idx, np.arange(len(head)), head[:, 0])
    right = np.interp(idx, np.arange(len(head)), head[:, 1])
    bent = finite(np.stack([left, right], axis=1))
    # Keep the original length so stems stay aligned from bar 1.
    bent = resample_length(bent, len(head))
    return finite(match_length(np.concatenate([bent, tail], axis=0), len(audio)))


def tape_stop(audio, seconds: float = 1.2, rate: int = RATE) -> np.ndarray:
    """Slow the start of the clip to a halt, pitch falling with the platter."""
    return _ramp(audio, rate, seconds, 1.0, 0.08)


def spin_up(audio, seconds: float = 1.2, rate: int = RATE) -> np.ndarray:
    """Start slow and low, then climb to full speed."""
    return _ramp(audio, rate, seconds, 0.08, 1.0)
