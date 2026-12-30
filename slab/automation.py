"""Parameter automation lanes. Points are seconds from the start of the song."""

from __future__ import annotations

import numpy as np

from .dsp.audio import RATE


def curve(points, length: int, rate: int = RATE, default: float = 0.0) -> np.ndarray:
    """Linear curve, held before the first point and after the last."""
    length = int(length)
    out = np.full(max(length, 0), float(default), dtype=np.float32)
    if length <= 0 or not points:
        return out
    cleaned = []
    for point in points:
        cleaned.append((max(0.0, float(point["t"])), float(point["v"])))
    cleaned.sort(key=lambda item: item[0])
    times = np.array([item[0] for item in cleaned], dtype=np.float64)
    values = np.array([item[1] for item in cleaned], dtype=np.float64)
    samples = np.arange(length, dtype=np.float64) / float(rate)
    out[:] = np.interp(samples, times, values, left=values[0], right=values[-1]).astype(np.float32)
    return out


def value_at(points, seconds: float, default: float = 0.0) -> float:
    if not points:
        return float(default)
    cleaned = sorted((max(0.0, float(point["t"])), float(point["v"])) for point in points)
    times = [item[0] for item in cleaned]
    values = [item[1] for item in cleaned]
    if seconds <= times[0]:
        return float(values[0])
    if seconds >= times[-1]:
        return float(values[-1])
    return float(np.interp(seconds, times, values))
