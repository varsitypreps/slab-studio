"""Shared helpers for SLAB DSP. Audio is float32 stereo at 48 kHz unless noted."""

from __future__ import annotations

import numpy as np

RATE = 48000


def as_stereo(audio) -> np.ndarray:
    data = np.asarray(audio, dtype=np.float32)
    if data.ndim == 1:
        data = np.stack([data, data], axis=1)
    if data.ndim != 2 or data.shape[1] not in (1, 2):
        raise ValueError("Audio must be mono or stereo samples")
    if data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)
    return np.ascontiguousarray(data, dtype=np.float32)


def finite(audio: np.ndarray) -> np.ndarray:
    out = np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)
    return np.ascontiguousarray(out, dtype=np.float32)


def peak_limit(audio: np.ndarray, ceiling: float = 0.99) -> np.ndarray:
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > ceiling > 0:
        audio = audio * np.float32(ceiling / peak)
    return finite(audio)


def match_length(audio: np.ndarray, samples: int) -> np.ndarray:
    if samples < 0:
        raise ValueError("Length must be zero or more samples")
    if len(audio) == samples:
        return audio
    if len(audio) > samples:
        return np.ascontiguousarray(audio[:samples], dtype=np.float32)
    pad = np.zeros((samples - len(audio), audio.shape[1]), dtype=np.float32)
    return np.concatenate([audio, pad], axis=0)


def resample_length(audio: np.ndarray, samples: int) -> np.ndarray:
    """Linear resample to an exact sample count. Changes pitch and tempo together."""
    audio = as_stereo(audio)
    if samples <= 0:
        return np.zeros((0, 2), dtype=np.float32)
    if len(audio) == 0:
        return np.zeros((samples, 2), dtype=np.float32)
    if len(audio) == samples:
        return audio
    src = np.linspace(0.0, 1.0, len(audio), endpoint=False)
    dst = np.linspace(0.0, 1.0, samples, endpoint=False)
    left = np.interp(dst, src, audio[:, 0])
    right = np.interp(dst, src, audio[:, 1])
    return finite(np.stack([left, right], axis=1))


def fade(audio: np.ndarray, samples: int) -> np.ndarray:
    audio = as_stereo(audio).copy()
    n = min(samples, len(audio) // 2)
    if n <= 1:
        return audio
    ramp = np.linspace(0.0, 1.0, n, dtype=np.float32)[:, None]
    audio[:n] *= ramp
    audio[-n:] *= ramp[::-1]
    return audio
