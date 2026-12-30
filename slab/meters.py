"""Peak, RMS, and a LUFS-style loudness estimate, plus clip detection."""

from __future__ import annotations

import numpy as np

from .dsp.audio import as_stereo

CLIP_AT = 0.999


def measure(audio, clip_at: float = CLIP_AT) -> dict:
    """Measure one buffer.

    LUFS here is an ungated stereo estimate: -0.691 + 10*log10(mean square).
    It tracks loudness for the meter. It is not a full ITU-R BS.1770 reading.
    """
    stereo = as_stereo(audio) if np.size(audio) else np.zeros((0, 2), dtype=np.float32)
    if stereo.size == 0:
        return {"peak": 0.0, "rms": 0.0, "lufs": -70.0, "clipped": False, "clip_samples": 0}
    peak = float(np.max(np.abs(stereo)))
    mean_square = float(np.mean(np.square(stereo, dtype=np.float64)))
    rms = float(np.sqrt(mean_square))
    lufs = -0.691 + 10.0 * float(np.log10(mean_square + 1e-12))
    clip_samples = int(np.count_nonzero(np.abs(stereo) >= clip_at))
    return {
        "peak": round(peak, 6),
        "rms": round(rms, 6),
        "lufs": round(lufs, 2),
        "clipped": bool(clip_samples or peak >= clip_at),
        "clip_samples": clip_samples,
    }
