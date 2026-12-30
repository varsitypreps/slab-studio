# SLAB Studio changelog

## 0.3.0 — Humanizer

- Per-stem Humanizer for any separator stem. Other tracks stay untouched.
- Factory presets for saxophone, guitar, bass, piano, drums, lead vocal, background/harmony vocal, ad-libs, rap/spoken vocal, church/Hammond organ, Rhodes, synth lead, synth pad, 808/sub bass, percussion, trumpet, trombone, horn section, strings, harmonica, lap steel/slide guitar, and Generic / Other.
- The separator label suggests a preset. The user can change it.
- Independent timing, pitch drift, vibrato, dynamics, attack, sustain, groove, dry/wet, seed, A/B, and bypass on every preset.
- User presets save and load from Application Support.
- Groove matching from another stem, including MIDI note starts.
- Audio-to-MIDI with an editable piano roll and `.mid` export at the song BPM.
- Processed export includes the humanized stem. Dry export stays dry.
- See [HUMANIZER.md](HUMANIZER.md).

## 0.2.0 — Phase 2

- The stem mixer loads generated songs and imported songs after HTDemucs 6-stem separation. Demo tones stay available as a fallback.
- One 48 kHz AudioContext is the playback clock. Every stem starts from the same time, and seek and loop stay lined up.
- Effect previews use the same Python DSP as export. Pitch, tempo, chop, tape stop, scratch, pan, saturation, and bass have live parameter controls.
- Chop follows the song BPM, with a beat grid.
- Automation lanes for stem volume, pan, and the active effect parameter play back and render on export.
- The master bus sums the stems, shows peak, RMS, and a LUFS-style reading, and holds a clip light until reset.
- The master effect selector writes the master channel. It no longer looks up a missing stem named master.
- Logic export writes dry and processed 24-bit 48 kHz WAV stems, optional master mix, and MIDI when the song has notes. Tempo and key stay in the file names, aligned from bar 1.
- Phase 2 tests cover render, export, automation, clip detection, and the shared clock.

## 0.1.0 — Phase 1

Based on ACE Music V1 Flash `d783cd027d0fbe971f96eefd39018a1195edb274`.

- Recorded the unmodified baseline, including tests that already fail on a 10 GB Mac.
- Added `slab/` DSP, mixer, Logic export, private library, and M1 defaults.
- Stem mixer on the page: fader, pan, mute, solo, meter, effect, master.
- Logic export: 24-bit 48 kHz WAV, aligned from bar 1, tempo and key in the file name.
- Default separator: HTDemucs 6-stem (MIT). DeFormer stays labeled non-commercial.
- Houston slab theme: glossy black desk, candy paint with flake, chrome and gold trim, neon script headers, wood-grain transport and mixer rails, elbow-wheel pan knobs, chrome fader caps. Candy purple, red, and blue.
- Original SVG logo and app icons.
- NOTICE and upstream merge notes.
- GitHub Actions job for macOS ARM64 tests and a Mac build artifact.

### Tree lean-up

Removed large upstream pictures and the site film that the app does not need to build or run:

- `docs/images/spin.webp`
- `docs/images/music-video.webp`
- `docs/images/flash-retake.gif`
- `docs/images/flash-prompts.gif`
- `docs/images/switch-tasks.gif`
- `src/tools/site/public/film/flash.mp4`

The root README is now SLAB Studio's README. Upstream guides remain under `docs/`.
