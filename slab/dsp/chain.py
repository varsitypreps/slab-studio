"""Apply a named effect or a chain of effects to one stem or the mix."""

from __future__ import annotations

from .bass import bass_enhance
from .chop import chop
from .pan import pan
from .pitch import pitch_shift
from .saturate import saturate
from .scratch import scratch
from .tape import spin_up, tape_stop
from .tempo import screw, time_stretch

EFFECTS = {
    "pitch": lambda audio, p: pitch_shift(audio, float(p.get("semitones", 0))),
    "stretch": lambda audio, p: time_stretch(audio, float(p.get("ratio", 1))),
    "screw": lambda audio, p: screw(audio, float(p.get("speed", 0.75))),
    "chop": lambda audio, p: chop(
        audio,
        bpm=float(p.get("bpm", 80)),
        repeats=int(p.get("repeats", 2)),
        division=float(p.get("division", 0.5)),
        start_beat=float(p.get("start_beat", 0)),
    ),
    "tape_stop": lambda audio, p: tape_stop(audio, seconds=float(p.get("seconds", 1.2))),
    "spin_up": lambda audio, p: spin_up(audio, seconds=float(p.get("seconds", 1.2))),
    "scratch": lambda audio, p: scratch(audio, cycles=int(p.get("cycles", 4))),
    "pan": lambda audio, p: pan(audio, float(p.get("position", 0))),
    "saturate": lambda audio, p: saturate(audio, drive=float(p.get("drive", 1.8))),
    "bass": lambda audio, p: bass_enhance(audio, gain_db=float(p.get("gain_db", 4))),
}


def apply_effect(audio, name: str, params: dict | None = None):
    if name not in EFFECTS:
        raise ValueError(f"Unknown effect '{name}'")
    return EFFECTS[name](audio, params or {})


def apply_chain(audio, chain: list[dict] | None):
    out = audio
    for step in chain or []:
        out = apply_effect(out, step["effect"], step.get("params") or {})
    return out
