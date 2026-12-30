"""Instrument presets. Every value is a starting point; each control stays independent."""

from __future__ import annotations

LABELS = {
    "saxophone": "Saxophone",
    "guitar": "Guitar",
    "bass": "Bass",
    "piano": "Piano",
    "drums": "Drums",
    "lead_vocal": "Lead vocal",
    "harmony_vocal": "Background / harmony vocal",
    "adlib_vocal": "Ad-libs",
    "rap_vocal": "Rap / spoken vocal",
    "organ": "Church / Hammond organ",
    "rhodes": "Rhodes / electric piano",
    "synth_lead": "Synth lead",
    "synth_pad": "Synth pad",
    "bass_808": "808 / sub bass",
    "percussion": "Percussion",
    "trumpet": "Trumpet",
    "trombone": "Trombone",
    "horn_section": "Horn section",
    "strings": "Strings",
    "harmonica": "Harmonica",
    "lap_steel": "Lap steel / slide guitar",
    "generic": "Generic / Other",
}


# timing_ms, drift_cents, vibrato_cents, vibrato_hz, dynamics, attack, sustain, groove
def _p(name, group, mode, timing, drift, vib, rate, dyn, attack, sustain, groove, note):
    return {
        "id": name,
        "name": LABELS.get(name, name.replace("_", " ")),
        "group": group,
        "mode": mode,
        "timing_ms": timing,
        "drift_cents": drift,
        "vibrato_cents": vib,
        "vibrato_hz": rate,
        "dynamics": dyn,
        "attack": attack,
        "sustain": sustain,
        "groove": groove,
        "wet": 1.0,
        "note": note,
    }


PRESETS = {
    "saxophone": _p("saxophone", "winds", "mono", 12, 6, 14, 5.2, 0.28, 0.08, 0.12, 0.35, "Breath and a slow pitch drift, with a light reed vibrato."),
    "guitar": _p("guitar", "strings", "poly", 10, 4, 6, 5.0, 0.22, 0.18, -0.04, 0.4, "Pick attack stays forward. Timing sits a little behind or ahead of the grid."),
    "bass": _p("bass", "bass", "mono", 8, 3, 2, 4.5, 0.18, 0.1, 0.08, 0.55, "Locks toward the drum groove. Pitch movement stays small."),
    "piano": _p("piano", "keys", "poly", 9, 2, 0, 5.0, 0.26, 0.12, 0.06, 0.3, "Chord timing and touch vary. No vibrato."),
    "drums": _p("drums", "drums", "poly", 6, 0, 0, 5.0, 0.2, 0.22, -0.08, 0.15, "Hits move only a few milliseconds. Attack is the main change."),
    "lead_vocal": _p("lead_vocal", "vocals", "mono", 11, 7, 16, 5.4, 0.24, 0.06, 0.1, 0.25, "Lead singing: drift, vibrato, and phrase dynamics. The key center stays put."),
    "harmony_vocal": _p("harmony_vocal", "vocals", "mono", 8, 4, 10, 5.0, 0.16, 0.04, 0.08, 0.3, "Background and harmony parts move less than the lead so the stack stays together."),
    "adlib_vocal": _p("adlib_vocal", "vocals", "mono", 14, 8, 12, 5.6, 0.3, 0.1, 0.04, 0.2, "Ad-libs can sit later and vary more in level."),
    "rap_vocal": _p("rap_vocal", "vocals", "mono", 16, 1.5, 0, 5.0, 0.22, 0.14, -0.02, 0.45, "Rap and spoken vocal: timing and consonants. Pitch drift stays light and vibrato stays off."),
    "organ": _p("organ", "keys", "poly", 6, 2, 5, 6.2, 0.12, 0.02, 0.16, 0.25, "Church and Hammond-style organ. Slow swell, light rotary-like pitch motion."),
    "rhodes": _p("rhodes", "keys", "poly", 9, 3, 4, 4.8, 0.24, 0.1, 0.1, 0.32, "Electric piano touch and a little tine movement."),
    "synth_lead": _p("synth_lead", "synth", "mono", 7, 3, 8, 5.5, 0.14, 0.06, 0.08, 0.28, "Synth lead with a controlled vibrato."),
    "synth_pad": _p("synth_pad", "synth", "poly", 4, 2, 3, 3.6, 0.1, -0.04, 0.18, 0.12, "Pads stay wide and slow. Timing barely moves."),
    "bass_808": _p("bass_808", "bass", "mono", 4, 1, 0, 4.0, 0.1, 0.16, 0.2, 0.5, "808 and sub bass stay in tune. The groove follow is the main human feel."),
    "percussion": _p("percussion", "drums", "poly", 8, 0, 0, 5.0, 0.26, 0.2, -0.1, 0.35, "Shakers, tambourine, and congas. Accents vary; pitch does not."),
    "trumpet": _p("trumpet", "horns", "mono", 10, 5, 11, 5.3, 0.26, 0.16, 0.06, 0.3, "Trumpet attacks and a moderate vibrato."),
    "trombone": _p("trombone", "horns", "mono", 12, 6, 9, 4.8, 0.24, 0.08, 0.12, 0.28, "Trombone slides stay in the key. Drift is slow."),
    "horn_section": _p("horn_section", "horns", "poly", 8, 3, 6, 5.0, 0.18, 0.1, 0.08, 0.34, "Section parts move together, less than a solo horn."),
    "strings": _p("strings", "strings", "poly", 7, 4, 7, 5.1, 0.16, 0.02, 0.14, 0.22, "Bowed strings: slow drift and a narrow vibrato."),
    "harmonica": _p("harmonica", "winds", "mono", 11, 6, 13, 5.0, 0.22, 0.08, 0.1, 0.26, "Harmonica breath and hand vibrato."),
    "lap_steel": _p("lap_steel", "strings", "mono", 10, 8, 10, 4.6, 0.18, 0.04, 0.16, 0.24, "Lap steel and slide guitar. Drift follows the slide without leaving the key."),
    "generic": _p("generic", "other", "poly", 8, 3, 4, 5.0, 0.16, 0.08, 0.04, 0.25, "A mild setting for any stem that has no closer preset."),
}

SUGGESTED = {
    "vocals": "lead_vocal",
    "drums": "drums",
    "bass": "bass",
    "guitar": "guitar",
    "piano": "piano",
    "other": "generic",
}

CONTROLS = (
    "timing_ms",
    "drift_cents",
    "vibrato_cents",
    "vibrato_hz",
    "dynamics",
    "attack",
    "sustain",
    "groove",
    "wet",
)


def preset_for_stem(stem: str) -> str:
    return SUGGESTED.get(stem, "generic")


def resolve(settings: dict | None) -> dict:
    settings = dict(settings or {})
    preset_id = settings.get("preset") or "generic"
    base = dict(PRESETS.get(preset_id) or PRESETS["generic"])
    for key in CONTROLS:
        if key in settings and settings[key] is not None:
            base[key] = float(settings[key])
    base["preset"] = preset_id if preset_id in PRESETS or settings.get("user_preset") else base["id"]
    base["seed"] = int(settings.get("seed", 1))
    base["bypass"] = bool(settings.get("bypass"))
    base["groove_stem"] = settings.get("groove_stem") or ""
    base["mode"] = settings.get("mode") or base["mode"]
    if settings.get("user_preset"):
        base["user_preset"] = settings["user_preset"]
    return base


def public_presets() -> dict:
    return {
        "presets": PRESETS,
        "suggested": SUGGESTED,
        "controls": list(CONTROLS),
    }
