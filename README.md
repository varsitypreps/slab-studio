# SLAB Studio

Local music desk for Southern soul, R&B, hip-hop, blues, and chopped-and-screwed records. Built for a MacBook with Apple silicon.

SLAB Studio is based on [ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) at commit `d783cd027d0fbe971f96eefd39018a1195edb274`. The engine still writes songs on your machine, splits stems, and exports MIDI. SLAB Studio adds a candy-paint desk, screw-style effects, a stem mixer, Logic Pro WAV export, and a private reference library.

This is not an ACE Music product. Upstream credits stay in [NOTICE](NOTICE), [LICENSE](LICENSE), and [docs/ACKNOWLEDGEMENTS.md](docs/ACKNOWLEDGEMENTS.md).

## What you can do

- Generate songs locally with the ACE Music V1 Flash models
- Separate stems (HTDemucs 6-stem by default, MIT)
- Mix stems with volume, pan, mute, solo, meters, and effects
- Screw, stretch, chop, tape-stop, scratch, pan, saturate, and lift the bass
- Export 24-bit 48 kHz WAV stems and a mix for Logic Pro, lined up from bar 1
- Keep a private reference library on this Mac only

## Install on a MacBook

Courtney's plain-English guide: [docs/slab/INSTALL-COURTNEY.md](docs/slab/INSTALL-COURTNEY.md)

Developers:

```sh
uv sync --extra mlx --locked
cargo build --locked
./target/debug/acemusic download
./target/debug/acemusic serve
```

Then open the address the service prints. The first model download is about 10 GB.

On an M1 with 16 GB, SLAB Studio keeps the 4-bit language model and staged generation, and prefers HTDemucs 6-stem.

## Docs

- [Install for Courtney](docs/slab/INSTALL-COURTNEY.md)
- [Architecture](docs/slab/ARCHITECTURE.md)
- [Baseline](docs/slab/BASELINE.md)
- [Reference library](docs/slab/REFERENCE-LIBRARY.md)
- [Known issues](docs/slab/KNOWN-ISSUES.md)
- [Changelog](docs/slab/CHANGELOG-SLAB.md)
- [Upstream updates](docs/slab/UPSTREAM.md)

## License

Source code from ACE Music V1 Flash stays Apache 2.0. Model weights stay under the ACE Music v1 Flash Community License. See [NOTICE](NOTICE).
