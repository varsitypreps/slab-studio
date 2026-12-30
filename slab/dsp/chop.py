"""Beat-synced repeats and stutters."""

from __future__ import annotations

import numpy as np

from .audio import RATE, as_stereo, fade, finite, match_length


def chop(audio, bpm: float = 80.0, rate: int = RATE, repeats: int = 2, division: float = 0.5, start_beat: float = 0.0) -> np.ndarray:
    """Repeat a beat slice in place (stutter) without changing song length.

    `division` is in beats: 0.5 is an eighth note at the given tempo.
    """
    audio = as_stereo(audio)
    if bpm <= 0:
        raise ValueError("BPM must be positive")
    repeats = int(repeats)
    if repeats < 1:
        raise ValueError("Repeats must be at least 1")
    beat = rate * 60.0 / bpm
    slice_len = max(1, int(round(beat * division)))
    start = int(round(start_beat * beat)) % max(1, len(audio))
    end = min(len(audio), start + slice_len)
    grain = fade(audio[start:end], min(64, max(1, (end - start) // 8)))
    if len(grain) == 0:
        return audio
    out = audio.copy()
    cursor = start
    for _ in range(repeats):
        stop = min(len(out), cursor + len(grain))
        out[cursor:stop] = grain[: stop - cursor]
        cursor += len(grain)
        if cursor >= len(out):
            break
    return finite(match_length(out, len(audio)))
