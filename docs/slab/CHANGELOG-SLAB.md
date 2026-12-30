# SLAB Studio changelog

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
