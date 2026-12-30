"""Onset and accent templates, and a bar-locked warp."""

from __future__ import annotations

import numpy as np

from ..dsp.audio import RATE, as_stereo, finite


def bar_samples(bpm: float, rate: int = RATE, beats: int = 4) -> int:
    tempo = float(bpm) if bpm else 72.0
    return max(1, int(round(rate * 60.0 / tempo * beats)))


def onset_envelope(audio, hop: int = 512):
    mono = np.abs(as_stereo(audio)).mean(axis=1)
    if len(mono) < hop:
        return np.zeros(1, dtype=np.float32), hop
    frames = 1 + (len(mono) - hop) // hop
    env = np.empty(frames, dtype=np.float32)
    for i in range(frames):
        env[i] = float(np.mean(mono[i * hop : i * hop + hop]))
    flux = np.maximum(0.0, np.diff(env, prepend=env[:1]))
    return flux, hop


def detect_onsets(audio, rate: int = RATE, hop: int = 512) -> list[tuple[int, float]]:
    flux, hop = onset_envelope(audio, hop)
    if flux.size < 3:
        return []
    thresh = float(flux.mean() + 0.6 * flux.std())
    found = []
    for i in range(1, len(flux) - 1):
        if flux[i] >= thresh and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]:
            found.append((min(len(as_stereo(audio)) - 1, i * hop), float(flux[i])))
    return found


def groove_template(reference, bpm: float, rate: int = RATE) -> list[dict]:
    bar = bar_samples(bpm, rate)
    onsets = detect_onsets(reference, rate)
    template = []
    for sample, accent in onsets:
        template.append({
            "bar": int(sample // bar),
            "offset": int(sample % bar),
            "accent": accent,
        })
    return template


def _bar_anchors(length: int, bar: int) -> list[int]:
    anchors = list(range(0, length, bar))
    if anchors[-1] != length:
        anchors.append(length)
    return anchors


def warp_to_map(audio, read_at: np.ndarray) -> np.ndarray:
    audio = as_stereo(audio)
    length = len(audio)
    read_at = np.clip(read_at, 0, max(0, length - 1))
    left = np.interp(read_at, np.arange(length), audio[:, 0])
    right = np.interp(read_at, np.arange(length), audio[:, 1])
    return finite(np.stack([left, right], axis=1))


def apply_groove(audio, reference, bpm: float, strength: float, rate: int = RATE) -> np.ndarray:
    """Move onsets toward the reference groove. Bar lines and length stay put."""
    audio = as_stereo(audio)
    strength = float(np.clip(strength, 0.0, 1.0))
    if strength <= 0 or reference is None or len(audio) == 0:
        return audio
    bar = bar_samples(bpm, rate)
    target = detect_onsets(audio, rate)
    guide = detect_onsets(reference, rate)
    if not target or not guide:
        return audio
    length = len(audio)
    anchors_out = _bar_anchors(length, bar)
    anchors_in = list(anchors_out)
    for sample, _accent in target:
        bar_index = sample // bar
        same = [g for g, _ in guide if g // bar == bar_index]
        if not same:
            continue
        nearest = min(same, key=lambda g: abs(g - sample))
        moved = int(round(sample + strength * (nearest - sample)))
        lo = bar_index * bar + 16
        hi = min(length, (bar_index + 1) * bar) - 16
        if hi <= lo:
            continue
        moved = int(np.clip(moved, lo, hi))
        anchors_out.append(moved)
        anchors_in.append(sample)
    order = np.argsort(anchors_out)
    out_pts = np.array(anchors_out, dtype=np.float64)[order]
    in_pts = np.array(anchors_in, dtype=np.float64)[order]
    # Keep the map strictly increasing.
    for i in range(1, len(out_pts)):
        if out_pts[i] <= out_pts[i - 1]:
            out_pts[i] = out_pts[i - 1] + 1
        if in_pts[i] <= in_pts[i - 1]:
            in_pts[i] = in_pts[i - 1] + 1
    out_pts[-1] = length
    in_pts[-1] = length
    read_at = np.interp(np.arange(length), out_pts, in_pts)
    return warp_to_map(audio, read_at)


def apply_timing(audio, bpm: float, timing_ms: float, rng: np.random.Generator, rate: int = RATE) -> np.ndarray:
    """Seeded timing variation inside each bar. Bar lines and length stay put."""
    audio = as_stereo(audio)
    timing_ms = float(timing_ms)
    if timing_ms <= 0 or len(audio) == 0:
        return audio
    bar = bar_samples(bpm, rate)
    max_shift = max(1, int(round(rate * timing_ms / 1000.0)))
    length = len(audio)
    anchors_out = _bar_anchors(length, bar)
    anchors_in = list(anchors_out)
    slices = 8
    for bar_start in range(0, length, bar):
        bar_end = min(length, bar_start + bar)
        span = bar_end - bar_start
        if span < slices * 8:
            continue
        for i in range(1, slices):
            src = bar_start + int(round(i * span / slices))
            shift = int(rng.integers(-max_shift, max_shift + 1))
            dst = int(np.clip(src + shift, bar_start + 16, bar_end - 16))
            anchors_out.append(dst)
            anchors_in.append(src)
    order = np.argsort(anchors_out)
    out_pts = np.array(anchors_out, dtype=np.float64)[order]
    in_pts = np.array(anchors_in, dtype=np.float64)[order]
    for i in range(1, len(out_pts)):
        if out_pts[i] <= out_pts[i - 1]:
            out_pts[i] = min(length, out_pts[i - 1] + 1)
        if in_pts[i] < in_pts[i - 1]:
            in_pts[i] = in_pts[i - 1]
    read_at = np.interp(np.arange(length), out_pts, in_pts)
    return warp_to_map(audio, read_at)


def groove_notes(notes: list[dict], template: list[dict], bpm: float, strength: float) -> list[dict]:
    """Move MIDI note starts toward the groove template. Duration stays editable."""
    strength = float(np.clip(strength, 0.0, 1.0))
    if strength <= 0 or not template:
        return notes
    beat = 60.0 / (float(bpm) if bpm else 72.0)
    bar = beat * 4
    moved = []
    for note in notes:
        item = dict(note)
        start = float(item["start"])
        bar_index = int(start // bar)
        offset = start - bar_index * bar
        same = [point for point in template if int(point["bar"]) == bar_index]
        if same:
            nearest = min(same, key=lambda point: abs(point["offset"] / RATE - offset))
            goal = nearest["offset"] / RATE
            item["start"] = bar_index * bar + offset + strength * (goal - offset)
            accent = float(nearest.get("accent") or 0)
            if accent > 0:
                item["velocity"] = int(np.clip(round(item["velocity"] * (1 - 0.25 * strength) + 90 * strength), 1, 127))
        moved.append(item)
    return moved
