"""Render stems and the master bus with the same DSP the mixer preview uses."""

from __future__ import annotations

import numpy as np

from .automation import curve, value_at
from .dsp.audio import RATE, as_stereo, finite, match_length
from .dsp.chain import apply_chain, apply_effect
from .dsp.pan import pan
from .humanizer.render import humanize
from .meters import measure

STEMS = ("vocals", "drums", "bass", "guitar", "piano", "other")
# Effects that keep length can follow an automation lane in short blocks.
BLOCK_EFFECTS = {"saturate", "bass", "pan", "chop", "tape_stop", "spin_up", "scratch"}
BLOCK = 2048
FX_KEYS = {
    "pitch": "semitones",
    "stretch": "ratio",
    "screw": "speed",
    "chop": "repeats",
    "tape_stop": "seconds",
    "spin_up": "seconds",
    "scratch": "cycles",
    "pan": "position",
    "saturate": "drive",
    "bass": "gain_db",
}


def with_song_bpm(chain, bpm) -> list:
    """Chop follows the song tempo unless the lane already names a BPM."""
    prepared = []
    for step in chain or []:
        item = {"effect": step.get("effect"), "params": dict(step.get("params") or {})}
        if item["effect"] == "chop" and bpm and "bpm" not in item["params"]:
            item["params"]["bpm"] = float(bpm)
        prepared.append(item)
    return prepared


def _crossfade_join(previous: np.ndarray, block: np.ndarray, fade: int = 32) -> np.ndarray:
    if previous.size == 0:
        return block
    fade = min(fade, len(previous), len(block))
    if fade <= 1:
        return np.concatenate([previous, block], axis=0)
    ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
    head = previous[:-fade]
    mixed = previous[-fade:] * (1.0 - ramp) + block[:fade] * ramp
    return np.concatenate([head, mixed, block[fade:]], axis=0)


def apply_effect_automated(audio, name: str, params: dict, points) -> np.ndarray:
    audio = as_stereo(audio)
    if not points:
        return apply_effect(audio, name, params)
    key = FX_KEYS.get(name)
    if name not in BLOCK_EFFECTS or not key:
        held = dict(params)
        if key:
            held[key] = value_at(points, 0.0, float(params.get(key, 0.0)))
        return apply_effect(audio, name, held)
    out = np.zeros((0, 2), dtype=np.float32)
    for start in range(0, len(audio), BLOCK):
        stop = min(len(audio), start + BLOCK)
        held = dict(params)
        held[key] = value_at(points, start / RATE, float(params.get(key, 0.0)))
        piece = apply_effect(audio[start:stop], name, held)
        piece = match_length(as_stereo(piece), stop - start)
        out = _crossfade_join(out, piece)
    return finite(match_length(out, len(audio)))


def apply_chain_automated(audio, chain, fx_lanes: dict | None):
    out = as_stereo(audio)
    fx_lanes = fx_lanes or {}
    for step in chain or []:
        name = step.get("effect")
        if not name:
            continue
        params = step.get("params") or {}
        key = FX_KEYS.get(name)
        points = None
        if key and isinstance(fx_lanes.get(key), list):
            points = fx_lanes.get(key)
        elif isinstance(fx_lanes.get(name), list):
            points = fx_lanes.get(name)
        out = apply_effect_automated(out, name, params, points)
    return out


def render_stem(audio, channel: dict | None, bpm=None, lanes: dict | None = None, reference=None) -> np.ndarray:
    """Apply the stem effect chain, then the humanizer. Volume, mute, and pan come later."""
    channel = channel or {}
    lanes = lanes or {}
    chain = with_song_bpm(channel.get("effects") or [], bpm)
    rendered = finite(apply_chain_automated(audio, chain, lanes.get("fx") or {}))
    settings = channel.get("humanizer")
    if isinstance(settings, dict) and settings.get("enabled", True):
        rendered = humanize(rendered, settings, bpm, reference)
    return finite(rendered)


def apply_channel_mix(audio, channel: dict | None, lanes: dict | None, length: int) -> np.ndarray:
    channel = channel or {}
    lanes = lanes or {}
    audio = match_length(as_stereo(audio), length)
    pan_points = lanes.get("pan")
    if pan_points:
        positions = curve(pan_points, length, default=float(channel.get("pan", 0.0)))
        left = np.empty(length, dtype=np.float32)
        right = np.empty(length, dtype=np.float32)
        # Pan in short blocks so the elbow wheel and the lane use the same law.
        for start in range(0, length, BLOCK):
            stop = min(length, start + BLOCK)
            piece = pan(audio[start:stop], float(positions[start]))
            left[start:stop] = piece[:, 0]
            right[start:stop] = piece[:, 1]
        audio = np.stack([left, right], axis=1)
    else:
        audio = pan(audio, float(channel.get("pan", 0.0)))
    volume_points = lanes.get("volume")
    if volume_points:
        gain = curve(volume_points, length, default=float(channel.get("volume", 1.0)))
    else:
        gain = np.full(length, float(channel.get("volume", 1.0)), dtype=np.float32)
    return finite(audio * gain[:, None])


def render_mix(stems: dict, channels: dict | None = None, master: float = 1.0, master_effects=None, automation: dict | None = None, bpm=None) -> dict:
    """Sum processed stems. The master is not peak-limited, so clips stay visible."""
    channels = channels or {}
    automation = automation or {}
    prepared = {name: as_stereo(audio) for name, audio in stems.items()}
    length = max((len(audio) for audio in prepared.values()), default=0)
    processed = {}
    for name, audio in prepared.items():
        audio = match_length(audio, length)
        settings = (channels.get(name) or {}).get("humanizer") or {}
        ref_name = settings.get("groove_stem") or ""
        reference = prepared.get(ref_name) if ref_name and ref_name != name else None
        if reference is not None:
            reference = match_length(reference, length)
        processed[name] = render_stem(audio, channels.get(name), bpm, automation.get(name), reference)
        length = max(length, len(processed[name]))
    solo = any(bool((channels.get(name) or {}).get("solo")) for name in processed)
    mix = np.zeros((length, 2), dtype=np.float32)
    rendered = {}
    meters = {}
    detail = {}
    for name, audio in processed.items():
        channel = channels.get(name) or {}
        audio = apply_channel_mix(audio, channel, automation.get(name), length)
        muted = bool(channel.get("mute")) or (solo and not channel.get("solo"))
        if muted:
            audio = np.zeros_like(audio)
        rendered[name] = audio
        reading = measure(audio)
        meters[name] = reading["peak"]
        detail[name] = reading
        mix += audio
    if master_effects:
        mix = apply_chain_automated(mix, with_song_bpm(master_effects, bpm), (automation.get("master") or {}).get("fx"))
        length = max(length, len(mix))
        mix = match_length(mix, length)
        for name in list(rendered):
            rendered[name] = match_length(rendered[name], length)
    mix = finite(mix * np.float32(master))
    reading = measure(mix)
    meters["master"] = reading["peak"]
    detail["master"] = reading
    return {"mix": mix, "stems": rendered, "meters": meters, "detail": detail, "clipped": reading["clipped"]}
