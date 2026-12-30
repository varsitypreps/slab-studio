"""Pitch drift, vibrato, dynamics, and transient shaping. Length stays the same."""

from __future__ import annotations

import numpy as np

from ..dsp.audio import RATE, as_stereo, finite


def _delay_mod(audio, delay_samples: np.ndarray) -> np.ndarray:
    audio = as_stereo(audio)
    n = len(audio)
    index = np.arange(n, dtype=np.float64) - delay_samples
    index = np.clip(index, 0, n - 1)
    left = np.interp(index, np.arange(n), audio[:, 0])
    right = np.interp(index, np.arange(n), audio[:, 1])
    return finite(np.stack([left, right], axis=1))


def apply_pitch(audio, drift_cents: float, vibrato_cents: float, vibrato_hz: float, rng: np.random.Generator, rate: int = RATE) -> np.ndarray:
    """Small cents motion from a modulated delay. Mean pitch stays at the source."""
    audio = as_stereo(audio)
    drift_cents = float(drift_cents)
    vibrato_cents = float(vibrato_cents)
    vibrato_hz = max(0.1, float(vibrato_hz))
    if (drift_cents <= 0 and vibrato_cents <= 0) or len(audio) < 8:
        return audio
    n = len(audio)
    t = np.arange(n, dtype=np.float64) / rate
    cents = np.zeros(n, dtype=np.float64)
    if drift_cents > 0:
        knots = max(2, int(n / rate) + 2)
        walk = rng.normal(0.0, 1.0, knots)
        walk -= walk.mean()
        peak = np.max(np.abs(walk)) or 1.0
        walk = walk / peak * drift_cents
        cents += np.interp(t, np.linspace(0, t[-1] if n > 1 else 1, knots), walk)
    if vibrato_cents > 0:
        cents += vibrato_cents * np.sin(2 * np.pi * vibrato_hz * t)
    # Remove any leftover bias so the key center does not move.
    cents -= cents.mean()
    ratio = np.power(2.0, cents / 1200.0)
    # delay slope creates the pitch change; integrate the ratio error.
    delay = np.cumsum(1.0 - ratio)
    delay -= delay.mean()
    return _delay_mod(audio, delay)


def apply_dynamics(audio, amount: float, rng: np.random.Generator, rate: int = RATE) -> np.ndarray:
    audio = as_stereo(audio)
    amount = float(np.clip(amount, 0.0, 1.0))
    if amount <= 0 or len(audio) == 0:
        return audio
    hop = max(1, rate // 20)
    knots = max(2, len(audio) // hop)
    curve = rng.normal(0.0, 1.0, knots)
    curve = np.interp(np.arange(len(audio)), np.linspace(0, len(audio) - 1, knots), curve)
    gain = 1.0 + amount * 0.35 * curve
    gain = np.clip(gain, 0.35, 1.8).astype(np.float32)
    return finite(audio * gain[:, None])


def apply_transients(audio, attack: float, sustain: float, rate: int = RATE) -> np.ndarray:
    audio = as_stereo(audio)
    attack = float(attack)
    sustain = float(sustain)
    if abs(attack) < 1e-4 and abs(sustain) < 1e-4:
        return audio
    mono = np.abs(audio).mean(axis=1)
    fast = np.copy(mono)
    slow = np.copy(mono)
    a_fast = np.exp(-1.0 / max(1.0, 0.004 * rate))
    a_slow = np.exp(-1.0 / max(1.0, 0.040 * rate))
    for i in range(1, len(mono)):
        fast[i] = a_fast * fast[i - 1] + (1 - a_fast) * mono[i]
        slow[i] = a_slow * slow[i - 1] + (1 - a_slow) * mono[i]
    transient = np.clip(fast - slow, 0, None)
    peak = float(np.max(transient)) or 1.0
    body_peak = float(np.max(slow)) or 1.0
    gain = 1.0 + attack * (transient / peak) + sustain * (slow / body_peak)
    gain = np.clip(gain, 0.2, 2.5).astype(np.float32)
    return finite(audio * gain[:, None])


def level_match(processed, reference) -> np.ndarray:
    processed = as_stereo(processed)
    reference = as_stereo(reference)
    ref = float(np.sqrt(np.mean(np.square(reference)))) if reference.size else 0.0
    got = float(np.sqrt(np.mean(np.square(processed)))) if processed.size else 0.0
    if ref <= 1e-8 or got <= 1e-8:
        return processed
    return finite(processed * np.float32(ref / got))
