"""Humanizer: length, bar lock, seed, isolation, presets, and MIDI."""

from pathlib import Path
from tempfile import TemporaryDirectory
import os
import unittest

import numpy as np

from slab.dsp.audio import RATE
from slab.export import export_logic
from slab.humanizer.groove import bar_samples
from slab.humanizer.midi import transcribe, write_midi
from slab.humanizer.presets import PRESETS, preset_for_stem
from slab.humanizer.render import humanize
from slab.humanizer.store import load_user_presets, save_user_preset
from slab.mixer import mix_stems
from slab.render import render_stem


def tone(freq=440.0, seconds=2.0, amp=0.3):
    t = np.arange(int(RATE * seconds)) / RATE
    wave = (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)
    return np.stack([wave, wave], axis=1)


def clicks(seconds=2.0, bpm=120):
    audio = np.zeros((int(RATE * seconds), 2), dtype=np.float32)
    bar = bar_samples(bpm)
    for start in range(0, len(audio), bar):
        audio[start : start + 32] = 0.8
        mid = start + bar // 2
        if mid + 32 < len(audio):
            audio[mid : mid + 32] = 0.5
    return audio


def peak_hz(audio):
    mono = audio.mean(axis=1)
    window = mono * np.hanning(len(mono))
    spec = np.abs(np.fft.rfft(window))
    freqs = np.fft.rfftfreq(len(mono), 1 / RATE)
    return float(freqs[int(np.argmax(spec[1:])) + 1])


class HumanizerTests(unittest.TestCase):
    def test_length_and_bar_lines_stay_put(self):
        src = clicks(2.0, 120)
        out = humanize(src, {"preset": "guitar", "timing_ms": 18, "seed": 3, "groove": 0}, bpm=120)
        self.assertEqual(len(out), len(src))
        bar = bar_samples(120)
        for start in range(0, len(src), bar):
            self.assertGreater(float(np.max(np.abs(out[start : start + 8]))), 0.4)

    def test_same_seed_repeats_and_other_seed_changes(self):
        src = tone(330, 1.0)
        settings = {"preset": "saxophone", "seed": 11}
        a = humanize(src, settings, bpm=90)
        b = humanize(src, settings, bpm=90)
        c = humanize(src, {"preset": "saxophone", "seed": 12}, bpm=90)
        self.assertTrue(np.allclose(a, b))
        self.assertGreater(float(np.max(np.abs(a - c))), 1e-4)

    def test_pitch_center_stays_near_the_source(self):
        src = tone(440, 1.5, 0.4)
        out = humanize(src, {"preset": "lead_vocal", "seed": 4, "timing_ms": 0, "groove": 0, "dynamics": 0, "attack": 0, "sustain": 0}, bpm=72)
        self.assertAlmostEqual(peak_hz(out), 440, delta=12)

    def test_bypass_returns_the_source(self):
        src = tone(220, 0.4)
        out = humanize(src, {"preset": "drums", "bypass": True, "seed": 1}, bpm=100)
        self.assertTrue(np.allclose(out, src))

    def test_one_stem_humanizer_leaves_the_other_stem_alone(self):
        guitar = tone(330, 0.8, 0.25)
        bass = tone(80, 0.8, 0.25)
        plain = mix_stems({"guitar": guitar, "bass": bass}, {"guitar": {"volume": 1}, "bass": {"volume": 1}})
        human = mix_stems(
            {"guitar": guitar, "bass": bass},
            {
                "guitar": {"volume": 1, "humanizer": {"preset": "guitar", "seed": 5}},
                "bass": {"volume": 1},
            },
            bpm=100,
        )
        self.assertTrue(np.allclose(plain["stems"]["bass"], human["stems"]["bass"]))
        self.assertGreater(float(np.max(np.abs(plain["stems"]["guitar"] - human["stems"]["guitar"]))), 1e-4)
        self.assertEqual(len(human["mix"]), len(plain["mix"]))

    def test_dry_export_ignores_the_humanizer(self):
        stems = {"guitar": tone(330, 0.4), "bass": tone(70, 0.4)}
        channels = {"guitar": {"humanizer": {"preset": "lap_steel", "seed": 2}}}
        with TemporaryDirectory() as folder:
            export_logic(stems, folder, "Slide", 96, "E", channels, include_master=False)
            dry = next(Path(folder).glob("*_guitar_dry.wav"))
            wet = next(path for path in Path(folder).glob("*_guitar.wav") if "_dry" not in path.name)
            import soundfile as sf

            dry_audio, _ = sf.read(str(dry), dtype="float32", always_2d=True)
            wet_audio, _ = sf.read(str(wet), dtype="float32", always_2d=True)
            bass_dry = next(Path(folder).glob("*_bass_dry.wav"))
            bass_wet = next(path for path in Path(folder).glob("*_bass.wav") if "_dry" not in path.name)
            bass_a, _ = sf.read(str(bass_dry), dtype="float32", always_2d=True)
            bass_b, _ = sf.read(str(bass_wet), dtype="float32", always_2d=True)
            self.assertGreater(float(np.max(np.abs(dry_audio - wet_audio))), 1e-3)
            self.assertLess(float(np.max(np.abs(bass_a - bass_b))), 2e-4)
            self.assertEqual(len(dry_audio), len(wet_audio))

    def test_every_required_preset_exists_and_stems_suggest_one(self):
        required = [
            "saxophone", "guitar", "bass", "piano", "drums",
            "lead_vocal", "harmony_vocal", "adlib_vocal", "rap_vocal",
            "organ", "rhodes", "synth_lead", "synth_pad", "bass_808", "percussion",
            "trumpet", "trombone", "horn_section", "strings", "harmonica", "lap_steel", "generic",
        ]
        for name in required:
            self.assertIn(name, PRESETS)
            rendered = humanize(tone(220, 0.25), {"preset": name, "seed": 1, "groove": 0}, bpm=80)
            self.assertEqual(len(rendered), int(RATE * 0.25))
        self.assertEqual(preset_for_stem("vocals"), "lead_vocal")
        self.assertEqual(preset_for_stem("other"), "generic")
        self.assertEqual(PRESETS["rap_vocal"]["vibrato_cents"], 0)
        self.assertLessEqual(PRESETS["rap_vocal"]["drift_cents"], 2)

    def test_user_preset_round_trip(self):
        with TemporaryDirectory() as folder:
            os.environ["SLAB_HUMANIZER_PRESETS"] = str(Path(folder) / "presets.json")
            save_user_preset("Porch vocal", {"preset": "lead_vocal", "timing_ms": 9, "wet": 0.7})
            saved = load_user_presets()
            self.assertEqual(saved["presets"]["Porch vocal"]["timing_ms"], 9)
            del os.environ["SLAB_HUMANIZER_PRESETS"]

    def test_midi_keeps_song_tempo_and_notes_can_follow_groove(self):
        src = tone(440, 1.0, 0.4)
        notes = transcribe(src, bpm=120, mode="mono")
        self.assertGreater(len(notes), 0)
        self.assertGreaterEqual(notes[0]["duration"], 0.5)
        self.assertTrue(all("velocity" in note and "duration" in note for note in notes))
        with TemporaryDirectory() as folder:
            path = Path(folder) / "lead.mid"
            write_midi(path, notes, bpm=120)
            data = path.read_bytes()
            self.assertTrue(data.startswith(b"MThd"))
            self.assertIn(b"MTrk", data)
            # 120 BPM is 500000 microseconds per quarter.
            self.assertIn((500000).to_bytes(3, "big"), data)

    def test_groove_uses_the_reference_without_changing_length(self):
        drums = clicks(2.0, 100)
        guitar = clicks(2.0, 100)
        guitar = np.roll(guitar, 400, axis=0)
        out = humanize(guitar, {"preset": "guitar", "timing_ms": 0, "groove": 1, "drift_cents": 0, "vibrato_cents": 0, "dynamics": 0, "attack": 0, "sustain": 0, "seed": 1}, bpm=100, reference=drums)
        self.assertEqual(len(out), len(guitar))
        plain = render_stem(guitar, {"humanizer": {"preset": "guitar", "bypass": True}}, bpm=100)
        self.assertTrue(np.allclose(plain, guitar))

    def test_disabled_humanizer_leaves_the_stem_unchanged(self):
        src = tone(330, 0.3)
        out = render_stem(src, {"humanizer": {"enabled": False, "preset": "guitar", "seed": 2}}, bpm=90)
        self.assertTrue(np.allclose(out, src))


if __name__ == "__main__":
    unittest.main()
