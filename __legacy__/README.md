# `__legacy__`

Code waiting to migrate into a brick or to die, and the map of where each path of it goes.

| File                         | Holds                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| [MIGRATION.md](MIGRATION.md) | one row per path of the code that runs today and its one destination; what a move must rewrite |
| [move.sh](move.sh)           | the scripted move of those trees into this folder, run once, at the quiet window               |

The map is the only place that ties the new tree to the old one: no brick, README or test of the skeleton names a path of today's code, and a rule of [the skeleton](../specs/architecture/skeleton/README.md) holds both sides.

The folder holds no code yet. At the quiet window, right after the old `spwn` binary is deleted, one commit runs the script and rewrites what the map lists. What the deletion of the old binary removes is deleted, never moved. From then on a folder leaves this one by migrating into the destination its row names, the row is deleted with it, and `git ls-files __legacy__ | wc -l` is the meter of the migration.

[The target architecture](../docs/concepts/target-architecture.md) says how a thing migrates.
