# Upstream

SLAB Studio is based on ACE Music V1 Flash.

| | |
| --- | --- |
| Upstream | https://github.com/ACE-Music/ACE-Music-V1-Flash |
| Recorded SHA | `d783cd027d0fbe971f96eefd39018a1195edb274` |
| Recorded subject | Merge pull request #355 |
| Code license | Apache 2.0 (`LICENSE`) |
| Weight license | ACE Music v1 Flash Community License |

The public GitHub tree for SLAB Studio does not share git history with upstream. This working copy does: `main` is the upstream commit above, and SLAB commits sit on top of it.

## Pull later upstream changes

From a clone that still has the upstream history:

```sh
git remote add upstream https://github.com/ACE-Music/ACE-Music-V1-Flash.git
git fetch upstream
git merge upstream/main
```

If a tree was unpacked without that history (the public `slab-studio` repo):

```sh
git remote add upstream https://github.com/ACE-Music/ACE-Music-V1-Flash.git
git fetch upstream
git merge --allow-unrelated-histories upstream/main
```

The first unrelated merge can conflict in `README.md`, branding, and `src/crates/acemusic/src/daemon/web_files.rs`. Keep the SLAB README, NOTICE, `slab/` package, and the four SLAB page files. Re-apply the small hooks in `web_files.rs`, `api.rs`, `daemon/mod.rs`, `build.rs`, and `runtime.rs`.

Cherry-pick is safer when only one upstream fix is needed:

```sh
git fetch upstream
git cherry-pick <upstream-sha>
```

Do not retrain or replace the model weights as part of an upstream merge.
