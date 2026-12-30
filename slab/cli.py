"""JSON helpers the desktop service and tests call."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from .defaults import DEFAULTS
from .dsp.audio import RATE, as_stereo
from .dsp.chain import EFFECTS, apply_chain, apply_effect
from .export import export_logic, read_audio, write_wav24
from .library import browse, import_song, library_root
from .mixer import mix_stems
from .humanizer.midi import notes_from_audio, write_midi
from .humanizer.presets import public_presets, preset_for_stem
from .humanizer.store import apply_user_preset, catalog, save_user_preset
from .render import render_stem


def _read_json(path: str | None):
    if not path or path == "-":
        return json.load(sys.stdin)
    return json.loads(Path(path).read_text(encoding="utf-8"))


def cmd_defaults(_args):
    print(json.dumps(DEFAULTS, indent=2))


def cmd_effects(_args):
    print(json.dumps({"effects": sorted(EFFECTS)}, indent=2))


def cmd_dsp(args):
    audio = read_audio(Path(args.input))
    if args.chain:
        chain = json.loads(Path(args.chain).read_text(encoding="utf-8"))
        out = apply_chain(audio, chain)
    else:
        params = json.loads(args.params) if args.params else {}
        out = apply_effect(audio, args.effect, params)
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    sf.write(args.output, as_stereo(out), RATE, subtype="PCM_24")
    print(json.dumps({"output": args.output, "samples": int(len(out))}))


def cmd_mix(args):
    spec = _read_json(args.spec)
    stems = {name: read_audio(Path(path)) for name, path in spec["stems"].items()}
    mixed = mix_stems(
        stems,
        spec.get("channels"),
        float(spec.get("master", 1)),
        spec.get("master_effects"),
        spec.get("automation"),
        spec.get("bpm"),
    )
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), mixed["mix"], RATE, subtype="PCM_24")
    print(json.dumps({"output": str(out), "meters": mixed["meters"]}))


def cmd_export(args):
    spec = _read_json(args.spec)
    stems = {name: read_audio(Path(path)) for name, path in spec["stems"].items()}
    manifest = export_logic(
        stems,
        spec["destination"],
        spec.get("title") or "song",
        spec.get("bpm"),
        spec.get("key") or "",
        spec.get("channels"),
        float(spec.get("master", 1)),
        spec.get("midi"),
        spec.get("master_effects"),
        spec.get("automation"),
        bool(spec.get("include_master", True)),
        bool(spec.get("include_dry", True)),
    )
    print(json.dumps(manifest, indent=2))


def cmd_library_import(args):
    record = import_song(
        args.source,
        title=args.title,
        bpm=args.bpm,
        key=args.key,
        genre=args.genre,
        rights=args.rights,
        stems=args.stem,
        root=Path(args.root) if args.root else None,
    )
    print(json.dumps(record, indent=2))


def cmd_library_browse(args):
    print(json.dumps(browse(Path(args.root) if args.root else None), indent=2))


def cmd_decode(args):
    audio = read_audio(Path(args.input))
    info = write_wav24(Path(args.output), audio)
    print(json.dumps(info))


def cmd_preview(args):
    spec = _read_json(args.spec)
    audio = read_audio(Path(spec["input"]))
    channel = {"effects": spec.get("effects") or [], "humanizer": spec.get("humanizer")}
    reference = read_audio(Path(spec["reference"])) if spec.get("reference") else None
    rendered = render_stem(audio, channel, spec.get("bpm"), {"fx": spec.get("fx") or {}}, reference)
    info = write_wav24(Path(args.output), rendered)
    print(json.dumps(info))


def cmd_preview_mix(args):
    spec = _read_json(args.spec)
    stems = {name: read_audio(Path(path)) for name, path in spec["stems"].items()}
    mixed = mix_stems(
        stems,
        spec.get("channels"),
        float(spec.get("master", 1)),
        spec.get("master_effects"),
        spec.get("automation"),
        spec.get("bpm"),
    )
    info = write_wav24(Path(args.output), mixed["mix"])
    info["meters"] = mixed["meters"]
    info["detail"] = mixed["detail"]
    info["clipped"] = mixed["clipped"]
    print(json.dumps(info))


def cmd_humanizer_presets(_args):
    data = public_presets()
    data["user"] = catalog()["user"]
    print(json.dumps(data))


def cmd_humanizer_save(args):
    settings = _read_json(args.settings)
    print(json.dumps(save_user_preset(args.name, settings)))


def cmd_humanizer_load(args):
    print(json.dumps(apply_user_preset(args.name)))


def cmd_humanizer_suggest(args):
    print(json.dumps({"stem": args.stem, "preset": preset_for_stem(args.stem)}))


def cmd_humanizer_midi(args):
    spec = _read_json(args.spec)
    audio = read_audio(Path(spec["input"]))
    reference = read_audio(Path(spec["reference"])) if spec.get("reference") else None
    result = notes_from_audio(audio, spec.get("humanizer"), spec.get("bpm") or 72, reference, spec.get("input"))
    if spec.get("notes"):
        result["notes"] = spec["notes"]
    midi = write_midi(args.output, result["notes"], spec.get("bpm") or 72)
    result["midi"] = midi
    print(json.dumps(result))


def cmd_demo_stems(args):
    """Write short aligned demo stems so the mixer can be opened without a model."""
    dest = Path(args.output)
    dest.mkdir(parents=True, exist_ok=True)
    rate = RATE
    seconds = float(args.seconds)
    t = np.arange(int(rate * seconds)) / rate
    stems = {
        "vocals": 0.18 * np.sin(2 * np.pi * 220 * t),
        "drums": 0.22 * np.sin(2 * np.pi * 60 * t) * (np.sin(2 * np.pi * 2 * t) > 0),
        "bass": 0.2 * np.sin(2 * np.pi * 55 * t),
        "guitar": 0.12 * np.sin(2 * np.pi * 330 * t),
        "piano": 0.1 * np.sin(2 * np.pi * 440 * t),
        "other": 0.08 * np.sin(2 * np.pi * 523 * t),
    }
    written = {}
    for name, mono in stems.items():
        path = dest / f"{name}.wav"
        stereo = np.stack([mono, mono * 0.96], axis=1).astype(np.float32)
        sf.write(str(path), stereo, rate, subtype="PCM_24")
        written[name] = str(path)
    print(json.dumps({"stems": written, "bpm": 72, "key": "Am", "title": "Demo slab"}))


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="slab", description="SLAB Studio helpers")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("defaults").set_defaults(func=cmd_defaults)
    sub.add_parser("effects").set_defaults(func=cmd_effects)

    dsp = sub.add_parser("dsp")
    dsp.add_argument("effect")
    dsp.add_argument("input")
    dsp.add_argument("output")
    dsp.add_argument("--params", default="")
    dsp.add_argument("--chain", default="")
    dsp.set_defaults(func=cmd_dsp)

    mix = sub.add_parser("mix")
    mix.add_argument("spec")
    mix.add_argument("output")
    mix.set_defaults(func=cmd_mix)

    export = sub.add_parser("export")
    export.add_argument("spec")
    export.set_defaults(func=cmd_export)

    lib_in = sub.add_parser("library-import")
    lib_in.add_argument("source")
    lib_in.add_argument("--title", default="")
    lib_in.add_argument("--bpm", type=float, default=None)
    lib_in.add_argument("--key", default="")
    lib_in.add_argument("--genre", default="")
    lib_in.add_argument("--rights", default="owned")
    lib_in.add_argument("--stem", action="append", default=[])
    lib_in.add_argument("--root", default="")
    lib_in.set_defaults(func=cmd_library_import)

    lib_br = sub.add_parser("library-browse")
    lib_br.add_argument("--root", default="")
    lib_br.set_defaults(func=cmd_library_browse)

    decode = sub.add_parser("decode")
    decode.add_argument("input")
    decode.add_argument("output")
    decode.set_defaults(func=cmd_decode)

    preview = sub.add_parser("preview")
    preview.add_argument("spec")
    preview.add_argument("output")
    preview.set_defaults(func=cmd_preview)

    preview_mix = sub.add_parser("preview-mix")
    preview_mix.add_argument("spec")
    preview_mix.add_argument("output")
    preview_mix.set_defaults(func=cmd_preview_mix)

    sub.add_parser("humanizer-presets").set_defaults(func=cmd_humanizer_presets)

    save = sub.add_parser("humanizer-save")
    save.add_argument("name")
    save.add_argument("settings")
    save.set_defaults(func=cmd_humanizer_save)

    load = sub.add_parser("humanizer-load")
    load.add_argument("name")
    load.set_defaults(func=cmd_humanizer_load)

    suggest = sub.add_parser("humanizer-suggest")
    suggest.add_argument("stem")
    suggest.set_defaults(func=cmd_humanizer_suggest)

    midi = sub.add_parser("humanizer-midi")
    midi.add_argument("spec")
    midi.add_argument("output")
    midi.set_defaults(func=cmd_humanizer_midi)

    demo = sub.add_parser("demo-stems")
    demo.add_argument("output")
    demo.add_argument("--seconds", default="2")
    demo.set_defaults(func=cmd_demo_stems)

    args = parser.parse_args(argv)
    args.func(args)
    return 0
