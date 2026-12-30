"""Audio-to-MIDI and a small Standard MIDI writer. No model download is required."""

from __future__ import annotations

import struct
from pathlib import Path

import numpy as np

from ..dsp.audio import RATE, as_stereo
from .groove import detect_onsets, groove_notes, groove_template
from .presets import resolve


def _hz_to_midi(hz: float) -> float:
    return 69.0 + 12.0 * np.log2(max(hz, 1e-6) / 440.0)


def _frame_pitch(frame: np.ndarray, rate: int) -> tuple[float, float]:
    windowed = frame * np.hanning(len(frame))
    spec = np.abs(np.fft.rfft(windowed))
    if spec.size < 4:
        return 0.0, 0.0
    spec[0] = 0
    peak = int(np.argmax(spec[1:]) + 1)
    hz = peak * rate / len(frame)
    conf = float(spec[peak] / (np.mean(spec) + 1e-9))
    return float(hz), conf


def transcribe(audio, bpm=72, mode: str = "mono", rate: int = RATE) -> list[dict]:
    """Built-in transcriber. Mono follows one pitch; poly keeps several peaks."""
    audio = as_stereo(audio)
    mono = audio.mean(axis=1)
    hop = 1024
    win = 2048
    notes = []
    active = []
    mode = "poly" if mode == "poly" else "mono"
    for start in range(0, max(0, len(mono) - win), hop):
        frame = mono[start : start + win]
        energy = float(np.sqrt(np.mean(frame * frame)))
        time = start / rate
        heard = []
        if energy > 0.01:
            if mode == "mono":
                hz, conf = _frame_pitch(frame, rate)
                if conf > 4 and 40 < hz < 2000:
                    heard.append(hz)
            else:
                spec = np.abs(np.fft.rfft(frame * np.hanning(win)))
                spec[0] = 0
                for _ in range(4):
                    peak = int(np.argmax(spec[1:]) + 1)
                    hz = peak * rate / win
                    if spec[peak] < 4 * np.mean(spec) or hz < 40 or hz > 2500:
                        break
                    heard.append(float(hz))
                    spec[max(1, peak - 2) : peak + 3] = 0
        still = []
        for note in active:
            if any(abs(_hz_to_midi(hz) - note["pitch"]) < 0.8 for hz in heard):
                note["end"] = time + win / rate
                still.append(note)
                heard = [hz for hz in heard if abs(_hz_to_midi(hz) - note["pitch"]) >= 0.8]
            else:
                notes.append(note)
        for hz in heard:
            still.append({
                "pitch": int(np.clip(round(_hz_to_midi(hz)), 0, 127)),
                "start": time,
                "end": time + win / rate,
                "velocity": int(np.clip(round(energy * 400), 1, 127)),
            })
        active = still
    notes.extend(active)
    cleaned = []
    for note in notes:
        duration = max(0.05, float(note["end"]) - float(note["start"]))
        cleaned.append({
            "pitch": int(note["pitch"]),
            "start": round(float(note["start"]), 4),
            "duration": round(duration, 4),
            "velocity": int(note["velocity"]),
        })
    cleaned.sort(key=lambda item: (item["start"], item["pitch"]))
    merged = []
    for note in cleaned:
        prev = next((item for item in reversed(merged) if item["pitch"] == note["pitch"]), None)
        if prev and note["start"] <= prev["start"] + prev["duration"] + 0.08:
            end = max(prev["start"] + prev["duration"], note["start"] + note["duration"])
            prev["duration"] = round(end - prev["start"], 4)
            prev["velocity"] = max(prev["velocity"], note["velocity"])
        else:
            merged.append(note)
    return merged


def transcribe_optional_basic_pitch(path: str, mode: str = "mono") -> list[dict] | None:
    """Use Spotify Basic Pitch when that Apache-2.0 package is installed."""
    try:
        from basic_pitch.inference import predict
    except Exception:
        return None
    _model, midi, _notes = predict(path)
    notes = []
    for instrument in midi.instruments:
        for note in instrument.notes:
            notes.append({
                "pitch": int(note.pitch),
                "start": float(note.start),
                "duration": float(max(0.05, note.end - note.start)),
                "velocity": int(note.velocity),
            })
    if mode == "mono" and notes:
        notes.sort(key=lambda item: (item["start"], -item["velocity"]))
    return notes


def _vlq(value: int) -> bytes:
    buffer = [value & 0x7F]
    value >>= 7
    while value:
        buffer.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(buffer))


def write_midi(path, notes: list[dict], bpm=72, ticks: int = 480) -> str:
    tempo = int(round(60_000_000 / (float(bpm) if bpm else 72.0)))
    events = [(0, b"\xff\x51\x03" + tempo.to_bytes(3, "big"))]
    for note in notes:
        start = max(0, int(round(float(note["start"]) * (float(bpm) if bpm else 72.0) / 60.0 * ticks)))
        end = start + max(1, int(round(float(note["duration"]) * (float(bpm) if bpm else 72.0) / 60.0 * ticks)))
        pitch = int(np.clip(int(note["pitch"]), 0, 127))
        velocity = int(np.clip(int(note["velocity"]), 1, 127))
        events.append((start, bytes([0x90, pitch, velocity])))
        events.append((end, bytes([0x80, pitch, 0])))
    events.append((events[-1][0] if events else 0, b"\xff\x2f\x00"))
    events.sort(key=lambda item: item[0])
    track = bytearray()
    last = 0
    for tick, payload in events:
        track += _vlq(tick - last)
        track += payload
        last = tick
    header = b"MThd" + struct.pack(">IHHH", 6, 0, 1, ticks)
    body = b"MTrk" + struct.pack(">I", len(track)) + track
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + body)
    return str(path)


def notes_from_audio(audio, settings: dict | None, bpm=72, reference=None, source_path: str | None = None) -> dict:
    params = resolve(settings)
    mode = params.get("mode") or "mono"
    engine = "slab"
    notes = None
    if source_path:
        notes = transcribe_optional_basic_pitch(source_path, mode)
        if notes is not None:
            engine = "basic-pitch"
    if notes is None:
        notes = transcribe(audio, bpm, mode)
    if reference is not None and params["groove"] > 0:
        notes = groove_notes(notes, groove_template(reference, bpm or 72), bpm or 72, params["groove"])
    return {"engine": engine, "mode": mode, "bpm": bpm, "notes": notes, "onsets": len(detect_onsets(audio))}
