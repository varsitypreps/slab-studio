"""Tempo change: pitch-preserving stretch, and classic screw slowdown."""

from __future__ import annotations

import numpy as np

from .audio import RATE, as_stereo, finite, match_length, resample_length


def time_stretch(audio, ratio: float, rate: int = RATE) -> np.ndarray:
    """Change duration without changing pitch.

    `ratio` is output length divided by input length. 2.0 is twice as long
    (half speed). Uses a small WSOLA hop so a sung note keeps its pitch.
    """
    audio = as_stereo(audio)
    if ratio <= 0:
        raise ValueError("Stretch ratio must be positive")
    if abs(ratio - 1.0) < 1e-6 or len(audio) < 64:
        return audio
    target = max(1, int(round(len(audio) * ratio)))
    window = min(2048, max(256, len(audio) // 4))
    hop_in = window // 4
    hop_out = max(1, int(round(hop_in * ratio)))
    win = np.hanning(window).astype(np.float32)[:, None]
    out_len = target + window
    out = np.zeros((out_len, 2), dtype=np.float32)
    norm = np.zeros((out_len, 1), dtype=np.float32)
    in_pos = 0
    out_pos = 0
    search = hop_in // 2
    while in_pos + window <= len(audio) and out_pos + window <= out_len:
        start = in_pos
        if out_pos > 0 and search > 0:
            lo = max(0, in_pos - search)
            hi = min(len(audio) - window, in_pos + search)
            best, best_score = start, -1e30
            needle = out[out_pos : out_pos + hop_out]
            for cand in range(lo, hi + 1, max(1, search // 8 or 1)):
                grain = audio[cand : cand + hop_out]
                score = float(np.dot(grain.ravel(), needle.ravel())) if len(needle) == len(grain) else -1e30
                if score > best_score:
                    best, best_score = cand, score
            start = best
        grain = audio[start : start + window] * win
        out[out_pos : out_pos + window] += grain
        norm[out_pos : out_pos + window] += win
        in_pos += hop_in
        out_pos += hop_out
    norm = np.maximum(norm, 1e-6)
    stretched = out[:target] / norm[:target]
    return finite(match_length(stretched, target))


def screw(audio, speed: float) -> np.ndarray:
    """Classic chopped-and-screwed slowdown: pitch and tempo drop together.

    `speed` is playback rate. 0.75 is a typical syrup screw (longer and lower).
    """
    audio = as_stereo(audio)
    if speed <= 0:
        raise ValueError("Screw speed must be positive")
    if abs(speed - 1.0) < 1e-6:
        return audio
    samples = max(1, int(round(len(audio) / speed)))
    return resample_length(audio, samples)
