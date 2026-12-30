"""Modular DSP: each effect is its own function on stereo float audio."""

from .bass import bass_enhance
from .chain import EFFECTS, apply_chain, apply_effect
from .chop import chop
from .pan import pan
from .pitch import pitch_shift
from .saturate import saturate
from .scratch import scratch
from .tape import spin_up, tape_stop
from .tempo import screw, time_stretch

__all__ = [
    "EFFECTS",
    "apply_chain",
    "apply_effect",
    "bass_enhance",
    "chop",
    "pan",
    "pitch_shift",
    "saturate",
    "scratch",
    "screw",
    "spin_up",
    "tape_stop",
    "time_stretch",
]
