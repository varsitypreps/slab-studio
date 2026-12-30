# Binary assets

The GitHub connector used to publish this repository can only write text files, so
the 43 binary files (images and the three SLAB Studio app icons) are not stored at
their normal paths in git. They are kept here in text form instead:

- `upstream-binaries.txt` lists the 40 images that are byte-identical to upstream
  ACE Music V1 Flash at `d783cd027d0fbe971f96eefd39018a1195edb274`, with the git
  blob SHA each one must match.
- `icons/` holds the three SLAB Studio app icons (`icon.icns`, `icon.ico`,
  `icon.png`) as base64 text, with their expected blob SHAs in `icons/SHA1SUMS`.

Restore them with:

    python3 .slab-assets/restore-binaries.py

The macOS build workflow runs this before compiling, because the CLI embeds
several of the web images. Every restored file is checked against its blob SHA.
