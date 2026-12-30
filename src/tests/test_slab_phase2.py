"""Phase 2 mixer, clock-aligned export, automation, meters, and chop tempo."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

import numpy as np
import soundfile as sf

from slab.automation import curve, value_at
from slab.dsp.audio import RATE
from slab.dsp.chop import chop
from slab.export import export_logic
from slab.meters import measure
from slab.mixer import mix_stems
from slab.render import render_stem


def tone(freq=440.0, seconds=0.5, amp=0.4):
    t = np.arange(int(RATE * seconds)) / RATE
    wave = (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)
    return np.stack([wave, wave], axis=1)


class Phase2RenderTests(unittest.TestCase):
    def test_master_sum_reports_a_clip_instead_of_hiding_it(self):
        stems = {"vocals": tone(220, 0.2, 0.8), "bass": tone(80, 0.2, 0.8)}
        mixed = mix_stems(stems, master=1.0)
        self.assertGreater(mixed["meters"]["master"], 1.0)
        self.assertTrue(mixed["clipped"])
        self.assertTrue(mixed["detail"]["master"]["clipped"])
        self.assertLess(mixed["detail"]["master"]["lufs"], 0.0)
        self.assertGreater(mixed["detail"]["master"]["rms"], 0.2)

    def test_quiet_master_is_not_marked_clipped(self):
        stems = {"guitar": tone(330, 0.2, 0.2)}
        mixed = mix_stems(stems, {"guitar": {"volume": 0.5}}, master=0.8)
        self.assertFalse(mixed["clipped"])
        reading = measure(mixed["mix"])
        self.assertAlmostEqual(reading["peak"], mixed["meters"]["master"], places=5)

    def test_volume_automation_rides_the_stem(self):
        stems = {"vocals": tone(440, 0.4, 0.5)}
        lanes = {"vocals": {"volume": [{"t": 0.0, "v": 1.0}, {"t": 0.4, "v": 0.0}]}}
        mixed = mix_stems(stems, {"vocals": {"volume": 1.0}}, automation=lanes)
        audio = mixed["stems"]["vocals"]
        start = float(np.max(np.abs(audio[: RATE // 20])))
        end = float(np.max(np.abs(audio[-RATE // 20 :])))
        self.assertGreater(start, 0.3)
        self.assertLess(end, start * 0.25)

    def test_pan_automation_moves_across_the_song(self):
        stems = {"piano": tone(440, 0.3, 0.4)}
        lanes = {"piano": {"pan": [{"t": 0.0, "v": -1.0}, {"t": 0.3, "v": 1.0}]}}
        mixed = mix_stems(stems, automation=lanes)
        audio = mixed["stems"]["piano"]
        early = float(np.mean(np.abs(audio[:1000, 0])))
        early_right = float(np.mean(np.abs(audio[:1000, 1])))
        late_left = float(np.mean(np.abs(audio[-1000:, 0])))
        late = float(np.mean(np.abs(audio[-1000:, 1])))
        self.assertGreater(early, early_right)
        self.assertGreater(late, late_left)

    def test_saturation_drive_automation_changes_the_stem(self):
        src = tone(180, 0.4, 0.35)
        dry = render_stem(src, {"effects": [{"effect": "saturate", "params": {"drive": 1.2}}]})
        driven = render_stem(
            src,
            {"effects": [{"effect": "saturate", "params": {"drive": 1.2}}]},
            lanes={"fx": {"drive": [{"t": 0.0, "v": 1.2}, {"t": 0.4, "v": 5.0}]}},
        )
        self.assertEqual(len(dry), len(src))
        self.assertGreater(float(np.max(np.abs(driven - dry))), 0.01)

    def test_chop_uses_the_song_bpm(self):
        src = tone(220, 1.0, 0.4)
        slow = mix_stems(
            {"drums": src},
            {"drums": {"effects": [{"effect": "chop", "params": {"repeats": 3, "division": 0.5}}]}},
            bpm=60,
        )
        fast = mix_stems(
            {"drums": src},
            {"drums": {"effects": [{"effect": "chop", "params": {"repeats": 3, "division": 0.5}}]}},
            bpm=120,
        )
        self.assertEqual(len(slow["mix"]), len(src))
        self.assertGreater(float(np.max(np.abs(slow["stems"]["drums"] - fast["stems"]["drums"]))), 0.01)
        explicit = chop(src, bpm=60, repeats=3, division=0.5)
        self.assertLess(float(np.max(np.abs(slow["stems"]["drums"] - explicit))), 1e-5)

    def test_master_effect_is_audible_on_the_sum(self):
        stems = {"bass": tone(70, 0.25, 0.3)}
        plain = mix_stems(stems)
        warmed = mix_stems(stems, master_effects=[{"effect": "saturate", "params": {"drive": 3.5}}])
        self.assertGreater(float(np.max(np.abs(warmed["mix"] - plain["mix"]))), 0.005)

    def test_curve_holds_the_ends(self):
        points = [{"t": 0.1, "v": 0.2}, {"t": 0.3, "v": 0.8}]
        drawn = curve(points, int(RATE * 0.4), default=0.0)
        self.assertAlmostEqual(float(drawn[0]), 0.2, places=4)
        self.assertAlmostEqual(float(drawn[-1]), 0.8, places=4)
        self.assertAlmostEqual(value_at(points, 0.2, 0.0), 0.5, places=4)


class Phase2ExportTests(unittest.TestCase):
    def test_export_writes_dry_and_processed_stems_plus_midi(self):
        stems = {"vocals": tone(220, 0.25, 0.3), "drums": tone(60, 0.2, 0.3)}
        channels = {"vocals": {"volume": 0.7, "effects": [{"effect": "saturate", "params": {"drive": 2.4}}]}}
        with TemporaryDirectory() as folder:
            midi = Path(folder) / "score.mid"
            midi.write_bytes(b"MThd")
            manifest = export_logic(
                stems,
                folder,
                "Night Drive",
                73,
                "D major",
                channels,
                master=0.9,
                midi_src=midi,
                automation={"vocals": {"volume": [{"t": 0.0, "v": 0.7}, {"t": 0.2, "v": 0.4}]}},
            )
            names = sorted(path.name for path in Path(folder).glob("*.wav"))
            self.assertTrue(any(name.endswith("_vocals_dry.wav") for name in names))
            self.assertTrue(any(name.endswith("_vocals.wav") and "_dry" not in name for name in names))
            self.assertTrue(any(name.endswith("_mix.wav") for name in names))
            self.assertTrue(Path(manifest["midi"]).is_file())
            lengths = set()
            for path in Path(folder).glob("*.wav"):
                info = sf.info(str(path))
                self.assertEqual(info.samplerate, 48000)
                self.assertEqual(info.subtype, "PCM_24")
                self.assertIn("73bpm", path.name)
                self.assertIn("D-major", path.name)
                lengths.add(info.frames)
            self.assertEqual(len(lengths), 1)
            dry, _ = sf.read(str(next(Path(folder).glob("*_vocals_dry.wav"))), dtype="float32", always_2d=True)
            wet, _ = sf.read(str(next(path for path in Path(folder).glob("*_vocals.wav") if "_dry" not in path.name)), dtype="float32", always_2d=True)
            self.assertGreater(float(np.max(np.abs(dry - wet))), 0.01)
            saved = json.loads((Path(folder) / "slab-export.json").read_text())
            self.assertEqual(saved["aligned_from"], "bar 1")
            self.assertIn("detail", saved)

    def test_clipped_export_keeps_the_warning(self):
        stems = {"vocals": tone(220, 0.15, 0.9), "bass": tone(70, 0.15, 0.9)}
        with TemporaryDirectory() as folder:
            manifest = export_logic(stems, folder, "Hot Bus", 80, "Am", include_master=True)
            self.assertTrue(manifest["clipped"])
            self.assertGreater(manifest["detail"]["master"]["peak"], 1.0)


if __name__ == "__main__":
    unittest.main()
