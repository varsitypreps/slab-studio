"""Stem mixer: per-stem volume, pan, mute, solo, and an effects chain, plus master."""

from __future__ import annotations

from .render import render_mix


def mix_stems(stems: dict, channels: dict | None = None, master: float = 1.0, master_effects=None, automation=None, bpm=None) -> dict:
    """Mix named stems.

    `channels` maps stem name to {volume, pan, mute, solo, effects}.
    Returns the mix, the rendered stems, and peak meters. The master sum is
    not limited, so a clip stays audible and measurable.
    """
    return render_mix(stems, channels, master, master_effects, automation, bpm)
