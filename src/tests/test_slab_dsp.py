"""SLAB DSP, mixer, export, and private library tests. No model weights needed."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

import numpy as np
import soundfile as sf

from slab.dsp.audio import RATE, as_stereo
from slab.dsp.bass import bass_enhance
from slab.dsp.chain import EFFECTS, apply_chain, apply_effect
from slab.dsp.chop import chop
from slab.dsp.pan import pan
from slab.dsp.pitch import pitch_shift
from slab.dsp.saturate import saturate
from slab.dsp.scratch import scratch
from slab.dsp.tape import spin_up, tape_stop
from slab.dsp.tempo import screw, time_stretch
from slab.export import export_logic, export_name
from slab.library import browse, import_song
from slab.mixer import mix_stems


def tone(freq=440.0, seconds=0.5, amp=0.4):
    t = np.arange(int(RATE * seconds)) / RATE
    wave = (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)
    return np.stack([wave, wave], axis=1)


def peak_hz(audio):
    mono = as_stereo(audio).mean(axis=1)
    window = mono * np.hanning(len(mono))
    spec = np.abs(np.fft.rfft(window))
    freqs = np.fft.rfftfreq(len(mono), 1 / RATE)
    return float(freqs[int(np.argmax(spec[1:])) + 1])


def assert_sane(test, audio, samples=None):
    audio = as_stereo(audio)
    test.assertTrue(np.isfinite(audio).all())
    test.assertFalse(np.isnan(audio).any())
    if samples is not None:
        test.assertEqual(len(audio), samples)
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    test.assertLessEqual(peak, 1.05)
    test.assertGreaterEqual(peak, 0.0)


class DspTests(unittest.TestCase):
    def test_pitch_shift_moves_a_tone_and_keeps_length(self):
        src = tone(440)
        up = pitch_shift(src, 12)
        assert_sane(self, up, len(src))
        self.assertGreater(peak_hz(up), 700)
        self.assertLess(peak_hz(up), 1100)

    def test_time_stretch_changes_length_and_keeps_pitch(self):
        src = tone(440, seconds=0.6)
        stretched = time_stretch(src, 1.5)
        assert_sane(self, stretched)
        self.assertGreater(len(stretched), len(src) * 1.3)
        self.assertLess(len(stretched), len(src) * 1.7)
        self.assertAlmostEqual(peak_hz(stretched), 440, delta=25)

    def test_screw_slows_and_lowers_pitch(self):
        src = tone(440, seconds=0.5)
        slowed = screw(src, 0.75)
        assert_sane(self, slowed)
        self.assertGreater(len(slowed), len(src))
        self.assertLess(peak_hz(slowed), 400)

    def test_chop_keeps_length(self):
        src = tone(220, seconds=1.0)
        out = chop(src, bpm=80, repeats=3, division=0.5)
        assert_sane(self, out, len(src))

    def test_tape_and_scratch_keep_length(self):
        src = tone(330, seconds=0.8)
        for fn in (tape_stop, spin_up, scratch):
            out = fn(src)
            assert_sane(self, out, len(src))

    def test_pan_saturate_bass_are_finite(self):
        src = tone(110, seconds=0.4)
        left = pan(src, -1)
        assert_sane(self, left, len(src))
        self.assertGreater(float(np.mean(np.abs(left[:, 0]))), float(np.mean(np.abs(left[:, 1]))))
        assert_sane(self, saturate(src, 2.2), len(src))
        boosted = bass_enhance(src, gain_db=5)
        assert_sane(self, boosted, len(src))

    def test_every_effect_runs(self):
        src = tone(196, seconds=0.4)
        for name in EFFECTS:
            out = apply_effect(src, name, {})
            assert_sane(self, out)
        chained = apply_chain(src, [{"effect": "saturate", "params": {"drive": 1.4}}, {"effect": "bass", "params": {}}])
        assert_sane(self, chained, len(src))


class MixerExportLibraryTests(unittest.TestCase):
    def test_mixer_mute_solo_and_master(self):
        stems = {"vocals": tone(440, 0.3, 0.3), "bass": tone(80, 0.3, 0.3)}
        mixed = mix_stems(stems, {"vocals": {"mute": True}, "bass": {"volume": 0.5}}, master=0.8)
        assert_sane(self, mixed["mix"], len(stems["vocals"]))
        self.assertEqual(mixed["meters"]["vocals"], 0.0)
        solo = mix_stems(stems, {"bass": {"solo": True}})
        self.assertEqual(solo["meters"]["vocals"], 0.0)
        self.assertGreater(solo["meters"]["bass"], 0.0)
        screwed = mix_stems(stems, {"vocals": {"effects": [{"effect": "screw", "params": {"speed": 0.75}}]}})
        assert_sane(self, screwed["mix"])
        self.assertGreater(len(screwed["mix"]), len(stems["vocals"]))
        self.assertEqual(len(screwed["stems"]["bass"]), len(screwed["mix"]))

    def test_logic_export_is_24bit_48k_aligned(self):
        stems = {"vocals": tone(220, 0.25), "drums": tone(60, 0.2)}
        with TemporaryDirectory() as folder:
            manifest = export_logic(stems, folder, "Night Drive", 72, "Am")
            wavs = list(Path(folder).glob("*.wav"))
            self.assertGreaterEqual(len(wavs), 3)
            lengths = set()
            for path in wavs:
                info = sf.info(str(path))
                self.assertEqual(info.samplerate, 48000)
                self.assertEqual(info.subtype, "PCM_24")
                lengths.add(info.frames)
            self.assertEqual(len(lengths), 1)
            self.assertIn("72bpm", export_name("Night Drive", 72, "Am", "vocals"))
            self.assertIn("Am", Path(manifest["files"][0]).name)

    def test_library_stays_in_the_given_folder(self):
        with TemporaryDirectory() as folder:
            root = Path(folder) / "library"
            src = Path(folder) / "take.wav"
            sf.write(str(src), tone(330, 0.2), RATE)
            record = import_song(src, title="Porch Light", bpm=68, key="E", genre="southern soul", rights="owned", root=root)
            listed = browse(root)
            self.assertEqual(listed["songs"][0]["title"], "Porch Light")
            self.assertTrue(record["lora_ready"])
            self.assertTrue((root / record["mix"]).is_file())
            self.assertNotIn(str(Path.cwd()), str(root))


if __name__ == "__main__":
    unittest.main()
