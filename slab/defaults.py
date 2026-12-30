"""Memory-safe defaults for an M1 Mac with 16 GB unified memory."""

DEFAULTS = {
    "machine": "Apple silicon M1, 16 GB unified memory",
    "language_model_bits": 4,
    "generation": "staged",
    "separator": "htdemucs-6s",
    "separator_family": "htdemucs_6stems",
    "separator_license": "MIT",
    "commercial_safe_separators": ["htdemucs", "htdemucs-6s", "mel-roformer", "dbs"],
    "noncommercial_separators": {
        "deformer": "CC-BY-NC-4.0 (non-commercial)",
        "deformer-s": "CC-BY-NC-4.0 (non-commercial)",
    },
    "notes": [
        "4-bit language model weights keep the M1 inside 16 GB.",
        "Staged generation writes the song first, then renders audio, which uses less memory at once.",
        "HTDemucs 6-stem is the default separator and is MIT licensed.",
        "DeFormer is CC-BY-NC and is marked non-commercial.",
    ],
}


def separator_label(model_id: str) -> str:
    if model_id in DEFAULTS["noncommercial_separators"]:
        return f"{model_id} · non-commercial · {DEFAULTS['noncommercial_separators'][model_id]}"
    if model_id in DEFAULTS["commercial_safe_separators"]:
        return f"{model_id} · commercial use OK"
    return f"{model_id} · check the model license"
