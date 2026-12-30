# Baseline

Recorded before SLAB Studio edits, on the unmodified ACE Music V1 Flash tree.

| | |
| --- | --- |
| Upstream SHA | `d783cd027d0fbe971f96eefd39018a1195edb274` |
| Machine | macOS Apple silicon, virtual M5 Pro, 10 GiB unified memory, 6 CPUs |
| Not this machine | Courtney's M1 MacBook with 16 GB |

## Hardware probe

```
System    macos aarch64
Memory    10 GiB
GPU 0     Apple M5 Pro (Virtual) · 10.0 GiB unified memory
Recommended: 4-bit language model, staged generation
```

`acemusic download` planned the MLX set: `lm-mlx-4bit`, `drafter`, `dit`, `decoder`, about 10.1 GiB.

## Tests on the unmodified tree

| Suite | Result |
| --- | --- |
| `cargo test --locked` | 137 + 140 passed, 0 failed |
| `pytest` | 592 passed, 76 skipped, 3 failed |
| `python -m unittest discover -s src/tests -t src` | 667 ran, 1 failure, 2 errors, 76 skipped |
| `node --test src/tests/web/*.test.cjs` | 403 passed, 1 failed |

The three Python failures are encoder tests. On a Mac under 24 GB, `small_mac()` is true, so the encode path returns out-of-memory and the fake encoder never runs:

- `test_a_full_gpu_unloads_the_models_and_loads_them_again`
- `test_the_models_cannot_be_replaced_until_they_are_loaded_again`
- `test_an_encoded_upload_can_be_cut_and_continued`

The Node failure is upstream `locales.test.cjs`: Vietnamese is missing a few strings, including the graphics-card timeout messages.

## End-to-end smoke

The MLX set downloaded: `lm-mlx-4bit`, `drafter`, `dit`, `decoder`, 10.1 GiB, into `~/.local/share/acemusic/models`.

After the SLAB hooks, the same machine loaded those models with MLX, 4-bit, staged generation. A short scored song ran:

```
acemusic run "southern soul, warm male vocal, slow pocket, 72 BPM" --abc --duration 12 --seed 7 -o /tmp/slab-e2e.wav --score-output /tmp/slab-e2e.mid
```

| | |
| --- | --- |
| Song id | `cd1616c2e89644d19333855ecc5df338` |
| Plan | 73 BPM, D major, 12 s |
| Audio | `/tmp/slab-e2e.wav`, 3.3 MB |
| MIDI | `/tmp/slab-e2e.mid`, 6.3 KB, via `abc2midi` |

This is a virtual 10 GiB Mac, not an M1 with 16 GB.

### Stems

HTDemucs 6-stem installed: engine `b677fc9b7517` (Metal) and weights `htdemucs-6stems-q8_0.gguf`, MIT.

The first `acemusic separate` used the Metal recipe. The audio.cpp server aborted on this VM's Apple Paravirtual GPU: `ggml-metal-ops.cpp:289: unsupported op`. The studio service stayed ready.

A CPU engine was then built (`cpu-htdemucs`) after installing Homebrew `libomp`. The first CPU configure had failed because OpenMP was missing. With the recipe set to `cpu`, the same song separated through the service:

```
acemusic separate cd1616c2e89644d19333855ecc5df338 --model htdemucs-6s --json -o /tmp/slab-service-stems --format wav
```

| | |
| --- | --- |
| Time | 11.68 s |
| Stems | drums, bass, other, vocals, guitar, piano |
| Length | 12.0 s, six files |
| Note | This short take put most energy in drums, bass, and guitar. Vocals, piano, and other stayed near silence. |

The recipe was set back to `metal` after the smoke, which is the Apple silicon default. A physical M1 still needs its own Metal stem run.

