# Architecture

SLAB Studio keeps the ACE Music V1 Flash engine, service, and page. New work lives beside that tree so later upstream merges stay small.

## Layout

| Path | Role |
| --- | --- |
| `acemusic/` | Upstream Python executor. Unchanged weights and architecture. |
| `src/crates/acemusic/` | Native service and CLI. Small hooks serve SLAB files and `/api/slab/*`. |
| `src/web/` | Upstream page plus `slab.css`, `slab.js`, `slab-humanizer.js`, `slab-engine.js`, `slab.html`, `slab-logo.svg`. |
| `slab/` | DSP, stem mixer, automation, meters, Logic export, private library, M1 defaults. |
| `slab/humanizer/` | Per-stem timing, pitch, dynamics, groove, presets, and MIDI. |
| `docs/slab/` | SLAB notes and the install guide. |

## Sound path

1. The upstream service generates a song, or an imported file is uploaded, then HTDemucs 6-stem splits it.
2. The mixer decodes those stems to WAV and plays them from one AudioContext clock. All stems start together; seek and loop use that same clock.
3. `slab.dsp` runs on one stem or the mix: pitch, time-stretch, classic screw, chop, tape stop, spin-up, scratch, pan, saturation, bass. Chop uses the song BPM unless a chop BPM is set.
4. Effect preview calls the same Python chain that export uses, then the page plays the returned buffer.
5. After the effect chain, `slab.humanizer` can humanize that one stem. Timing stays bar-locked. Pitch drift and vibrato stay in cents around the source key. A groove reference is another dry stem. Other stems are not passed through this step.
6. `slab.mixer` applies per-stem volume, pan, mute, solo, effects, and automation, then sums the master. The sum is not peak-limited, so a clip stays measurable.
7. Master meters report peak, RMS, and an ungated LUFS-style estimate. A clip light holds until reset.
8. `slab.export` writes dry `{part}_dry.wav` and processed `{part}.wav` files, an optional mix, and MIDI when notes exist. Names include tempo and key. Every file is padded to the same length from bar 1. Dry files skip the humanizer. Processed files include it when that stem has the Humanizer on.

DSP uses NumPy and SciPy only.

## Page

The workbench stays the upstream page. `slab.js` paints the candy theme, adds the stem mixer, library, and About panels, and talks to `/api/slab/*` and the existing song and stem routes. `slab-humanizer.js` is the Humanizer panel, A/B listen, and MIDI roll. `slab-engine.js` holds the shared clock, automation curve, and master-bus readings. Candy purple is the default; red and blue are a switch in the bar.

Humanizer preview renders the wet stem with the same Python path as export. Dry/wet, bypass, and A/B then switch or mix those buffers on the shared clock. User presets stay in Application Support.

An imported song goes through `/api/library/upload`, then `POST /api/sessions/{id}/stems` with `htdemucs-6s`. When separation finishes, the mixer loads the six stems.

## Defaults for an M1 with 16 GB

- 4-bit language model
- Staged generation
- HTDemucs 6-stem (MIT)
- DeFormer labeled non-commercial (CC-BY-NC-4.0)

## Private library

Songs copy into `~/Library/Application Support/SLAB Studio/reference-library` unless `SLAB_LIBRARY_DIR` is set. Nothing in that folder is committed or uploaded.
