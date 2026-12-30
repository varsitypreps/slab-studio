# Private reference library

The library is local user data. It is not part of the git repo.

## Where it lives

Default folder:

`~/Library/Application Support/SLAB Studio/reference-library`

Override with `SLAB_LIBRARY_DIR`.

Each song gets an id folder with the mix, optional stems, and a row in `index.json`.

## Metadata

| Field | Meaning |
| --- | --- |
| title | Song name |
| bpm | Tempo, if known |
| key | Key, if known |
| genre | Free text, for example chopped and screwed |
| stems | Optional stem files copied beside the mix |
| rights | `owned`, `licensed`, or `unknown` |
| lora_ready | True only when rights are `owned` |

## Import and browse

In the page: **Reference library**.

From a terminal, in the repo:

```sh
uv run python -m slab library-import song.wav --title "Night Drive" --bpm 72 --key Am --genre "chopped and screwed" --rights owned
uv run python -m slab library-browse
```

## Later LoRA

Phase 1 does not train. Owned songs are marked ready so a later LoRA job can read them. Licensed and unknown songs stay in the library for listening and notes, not for training.

Never commit this folder. Never upload it.
