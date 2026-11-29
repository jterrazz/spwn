# `__legacy__`

The code the target replaces, placed and not migrated, and the map of where each path of it goes.

| File                         | Holds                                                                    |
| ---------------------------- | ------------------------------------------------------------------------ |
| [MIGRATION.md](MIGRATION.md) | one row per path placed here and its one destination in the target       |
| [move.sh](move.sh)           | the scripted move of every tree and root file into this folder           |

Nothing here is expected to build: the import paths, the workspaces and the pipelines still say where each file used to be. Its `README.md`, `CLAUDE.md`, `Makefile` and configuration are the old root's, kept at the same relative path so the move reads as renames.

Nothing outside this folder imports it or points to it, and a rule of the target holds that. A folder leaves by migrating into the destination its row names; `git ls-files __legacy__ | wc -l` is the meter.
