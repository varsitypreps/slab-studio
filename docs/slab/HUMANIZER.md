# SLAB Humanizer

The Humanizer works on one stem at a time. Other stems stay as they were. Every factory preset uses the same independent controls: timing, pitch drift, vibrato depth, vibrato rate, dynamics, attack, sustain, groove, dry/wet, seed, A/B, and bypass. Changing a preset fills those controls. You can still move any one of them afterward.

Open **Humanizer** from the SLAB bar. Pick the stem. The separator label suggests a preset (`vocals` → lead vocal, `drums` → drums, `bass` → bass, `guitar` → guitar, `piano` → piano, `other` → Generic / Other). You can change the preset. Turn **On** to hear it. **A** is the dry stem after any mixer effect. **B** is the humanized stem, level-matched to A. Dry/wet mixes those two. Bypass returns the dry stem without clearing the settings.

Timing variation stays inside each bar, so the stem length and the bar lines stay put. Pitch drift and vibrato are in cents. The cents curve is centered, so the key does not move. Randomness is seeded: the same seed writes the same stem again.

Groove matching reads onsets and accents from another stem and pulls this stem, or its MIDI notes, toward that feel. Strength is the groove control.

Audio-to-MIDI uses a built-in reader and needs no model download. If Spotify Basic Pitch is installed, that Apache-2.0 package is used instead. The piano roll can change start, duration, velocity, and pitch. **Export .mid** writes Standard MIDI at the song BPM.

Saved presets live in `~/Library/Application Support/SLAB Studio/humanizer-presets.json`, or in the file named by `SLAB_HUMANIZER_PRESETS`. They are not committed.

Processed Logic export includes the humanizer. Dry export stays the separated stem.

## Factory presets

Values below are the starting points. Units: timing in milliseconds, drift and vibrato in cents, vibrato rate in Hz, dynamics and groove from 0 to 1, attack and sustain as signed amounts.

| Preset | Timing | Drift | Vibrato | Rate | Dynamics | Attack | Sustain | Groove | MIDI mode | What it is for |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Saxophone | 12 | 6 | 14 | 5.2 | 0.28 | 0.08 | 0.12 | 0.35 | mono | Breath and a slow pitch drift, with a light reed vibrato. |
| Guitar | 10 | 4 | 6 | 5.0 | 0.22 | 0.18 | -0.04 | 0.40 | poly | Pick attack stays forward. Timing sits a little behind or ahead of the grid. |
| Bass | 8 | 3 | 2 | 4.5 | 0.18 | 0.10 | 0.08 | 0.55 | mono | Locks toward the drum groove. Pitch movement stays small. |
| Piano | 9 | 2 | 0 | 5.0 | 0.26 | 0.12 | 0.06 | 0.30 | poly | Chord timing and touch vary. No vibrato. |
| Drums | 6 | 0 | 0 | 5.0 | 0.20 | 0.22 | -0.08 | 0.15 | poly | Hits move only a few milliseconds. Attack is the main change. |
| Lead vocal | 11 | 7 | 16 | 5.4 | 0.24 | 0.06 | 0.10 | 0.25 | mono | Lead singing: drift, vibrato, and phrase dynamics. The key center stays put. |
| Background / harmony vocal | 8 | 4 | 10 | 5.0 | 0.16 | 0.04 | 0.08 | 0.30 | mono | Background and harmony parts move less than the lead so the stack stays together. |
| Ad-libs | 14 | 8 | 12 | 5.6 | 0.30 | 0.10 | 0.04 | 0.20 | mono | Ad-libs can sit later and vary more in level. |
| Rap / spoken vocal | 16 | 1.5 | 0 | 5.0 | 0.22 | 0.14 | -0.02 | 0.45 | mono | Timing and consonants. Pitch drift stays light and vibrato stays off. |
| Church / Hammond organ | 6 | 2 | 5 | 6.2 | 0.12 | 0.02 | 0.16 | 0.25 | poly | Slow swell and a light rotary-like pitch motion. |
| Rhodes / electric piano | 9 | 3 | 4 | 4.8 | 0.24 | 0.10 | 0.10 | 0.32 | poly | Electric piano touch and a little tine movement. |
| Synth lead | 7 | 3 | 8 | 5.5 | 0.14 | 0.06 | 0.08 | 0.28 | mono | Controlled vibrato on a lead line. |
| Synth pad | 4 | 2 | 3 | 3.6 | 0.10 | -0.04 | 0.18 | 0.12 | poly | Pads stay wide and slow. Timing barely moves. |
| 808 / sub bass | 4 | 1 | 0 | 4.0 | 0.10 | 0.16 | 0.20 | 0.50 | mono | Stays in tune. Groove follow is the main human feel. |
| Percussion | 8 | 0 | 0 | 5.0 | 0.26 | 0.20 | -0.10 | 0.35 | poly | Shakers, tambourine, and congas. Accents vary. Pitch does not. |
| Trumpet | 10 | 5 | 11 | 5.3 | 0.26 | 0.16 | 0.06 | 0.30 | mono | Attacks and a moderate vibrato. |
| Trombone | 12 | 6 | 9 | 4.8 | 0.24 | 0.08 | 0.12 | 0.28 | mono | Slides stay in the key. Drift is slow. |
| Horn section | 8 | 3 | 6 | 5.0 | 0.18 | 0.10 | 0.08 | 0.34 | poly | Section parts move together, less than a solo horn. |
| Strings | 7 | 4 | 7 | 5.1 | 0.16 | 0.02 | 0.14 | 0.22 | poly | Bowed strings: slow drift and a narrow vibrato. |
| Harmonica | 11 | 6 | 13 | 5.0 | 0.22 | 0.08 | 0.10 | 0.26 | mono | Breath and hand vibrato. |
| Lap steel / slide guitar | 10 | 8 | 10 | 4.6 | 0.18 | 0.04 | 0.16 | 0.24 | mono | Drift follows the slide without leaving the key. |
| Generic / Other | 8 | 3 | 4 | 5.0 | 0.16 | 0.08 | 0.04 | 0.25 | poly | A mild setting for any stem that has no closer preset. |

Every preset starts at full wet. Dry/wet, bypass, seed, and A/B are the same on all of them.

## Licenses

- Humanizer DSP, groove, and the built-in MIDI reader are SLAB Studio code. They use NumPy and SciPy only.
- Spotify Basic Pitch is optional and Apache-2.0. It is used only when that package is already installed. Weights are not stored in git.
- ROSVOT vocal MIDI already in ACE Music uses Apache-2.0 checkpoints and MIT code. It needs a download and is not required for the Humanizer.
- dettato is Apache-2.0 and also optional.
- MuScriptor and SheetSage2 are CC-BY-NC. The Humanizer does not use them.
