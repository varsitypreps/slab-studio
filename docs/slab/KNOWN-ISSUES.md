# Known issues

- This Phase 1 tree was built on a virtual Mac with 10 GB unified memory, not a physical M1 with 16 GB. Memory-safe defaults follow the upstream Apple silicon rules, but a real M1 16 GB run is still needed.
- Three upstream encoder tests fail on a Mac under 24 GB because `small_mac()` returns out-of-memory before the fake encoder runs. That is an upstream test limit on this machine, not a SLAB DSP failure.
- Upstream `locales.test.cjs` fails: the Vietnamese catalog is missing a few English strings.
- Upstream stores library stems as Opus. Logic export decodes those files to 24-bit WAV. Separation does not yet write lossless WAV straight into the library.
- The desktop updater still reads ACE Music release files, but SLAB Studio turns its update checks off, so it will not offer or install an ACE Music release over SLAB Studio.
- The macOS app is ad-hoc signed. Gatekeeper will ask you to open it with right-click the first time.
- Model download is about 10 GB and is not stored in git.
- DeFormer separation is CC-BY-NC. It is available and marked non-commercial.
- The private library does not train a LoRA yet.
- On this virtual Mac, HTDemucs Metal aborted (`unsupported op` on the Apple Paravirtual GPU). The same song separated on the CPU engine. A physical M1 Metal run is still needed.
- The 12-second smoke song put most of its energy in drums, bass, and guitar. The vocal stem was nearly silent.
- The GitHub copy stores images and app icons in text form under .slab-assets/. Run python3 .slab-assets/restore-binaries.py after cloning before building locally.
- The desktop app download is ad-hoc signed and not notarized. macOS asks for right-click, Open the first time.
