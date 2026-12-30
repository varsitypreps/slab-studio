#!/usr/bin/env python3
"""Restore SLAB Studio binary assets that the text-only GitHub push could not carry.

The GitHub connector used to publish this repository writes text files only, so the
binary images and icons are kept in two text forms:

* 40 files that are byte-identical to upstream ACE Music V1 Flash at
  d783cd027d0fbe971f96eefd39018a1195edb274 are listed in
  .slab-assets/upstream-binaries.txt and downloaded from that public commit.
* The 3 SLAB Studio app icons are stored base64-encoded in .slab-assets/icons/.

Every restored file is checked against its expected git blob SHA, so a wrong or
corrupted download fails loudly. Files that already exist with the right content
are left alone, so this is safe to run on a full checkout too.
"""
import base64
import hashlib
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / ".slab-assets"
UPSTREAM = "https://raw.githubusercontent.com/ACE-Music/ACE-Music-V1-Flash/d783cd027d0fbe971f96eefd39018a1195edb274/"


def blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def main() -> int:
    failures = []
    restored = 0
    for line in (ASSETS / "upstream-binaries.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        sha, path = line.split(" ", 1)
        target = ROOT / path
        if target.exists() and blob_sha(target.read_bytes()) == sha:
            continue
        with urllib.request.urlopen(UPSTREAM + path, timeout=60) as resp:
            data = resp.read()
        if blob_sha(data) != sha:
            failures.append(f"{path}: upstream download does not match {sha}")
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        restored += 1
    for line in (ASSETS / "icons" / "SHA1SUMS").read_text().splitlines():
        sha, name = line.split()
        target = ROOT / "src" / "desktop" / "src-tauri" / "icons" / name
        if target.exists() and blob_sha(target.read_bytes()) == sha:
            continue
        data = base64.b64decode((ASSETS / "icons" / f"{name}.b64").read_text())
        if blob_sha(data) != sha:
            failures.append(f"{name}: stored base64 does not match {sha}")
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        restored += 1
    for f in failures:
        print("ERROR", f, file=sys.stderr)
    print(f"restored {restored} binary file(s); {len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
