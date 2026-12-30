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
- On this virtual Mac, model warm-up failed with a Metal GPU timeout, and HTDemucs Metal closed the connection. The same imported song separated after the local recipe was switched to CPU, then the recipe was set back to Metal. A physical M1 Metal run is still needed.
- The 12-second smoke song put most of its energy in drums, bass, and guitar. The vocal stem was nearly silent.
- The master LUFS reading is an ungated loudness estimate from mean square. It is not a full ITU-R BS.1770 meter.
- Effect automation for length-changing effects (pitch, stretch, screw) uses the lane value at the start of the render. Saturation, bass, pan, chop, tape stop, spin-up, and scratch follow the lane in short blocks.
- A master effect preview renders the summed mix, so stem faders update after that render finishes. With no master effect, faders stay live on the stem graph.
- Logic WAV export clips samples past full scale and records the clip in the export manifest. It does not quietly turn the whole file down.
- The GitHub copy stores images and app icons in text form under .slab-assets/. Run python3 .slab-assets/restore-binaries.py after cloning before building locally.
- The desktop app download is ad-hoc signed and not notarized. macOS asks for right-click, Open the first time.
