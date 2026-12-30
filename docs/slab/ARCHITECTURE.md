# Architecture

SLAB Studio keeps the ACE Music V1 Flash engine, service, and page. New work lives beside that tree so later upstream merges stay small.

## Layout

| Path | Role |
| --- | --- |
| `acemusic/` | Upstream Python executor. Unchanged weights and architecture. |
| `src/crates/acemusic/` | Native service and CLI. Small hooks serve SLAB files and `/api/slab/*`. |
| `src/web/` | Upstream page plus `slab.css`, `slab.js`, `slab.html`, `slab-logo.svg`. |
| `slab/` | DSP, stem mixer, Logic export, private library, M1 defaults. |
| `docs/slab/` | SLAB notes and the install guide. |

## Sound path

1. The upstream service generates a song and can split stems.
2. Library stems are stored as Opus by upstream. SLAB export decodes them (or reads WAV) and writes 24-bit 48 kHz WAV.
3. `slab.dsp` runs on one stem or the mix: pitch, time-stretch, classic screw, chop, tape stop, spin-up, scratch, pan, saturation, bass.
4. `slab.mixer` applies per-stem volume, pan, mute, solo, and an effects chain, then a master fader.
5. `slab.export` writes `{title}_{bpm}bpm_{key}_{part}.wav` files, pads every stem to the same length from bar 1, and can copy a MIDI file beside them.

DSP uses NumPy and SciPy only.

## Page

The workbench stays the upstream page. `slab.js` paints the candy theme, adds the stem mixer, library, and About panels, and talks to `/api/slab/*`. Candy purple is the default; red and blue are a switch in the bar.

## Defaults for an M1 with 16 GB

- 4-bit language model
- Staged generation
- HTDemucs 6-stem (MIT)
- DeFormer labeled non-commercial (CC-BY-NC-4.0)

## Private library

Songs copy into `~/Library/Application Support/SLAB Studio/reference-library` unless `SLAB_LIBRARY_DIR` is set. Nothing in that folder is committed or uploaded.
