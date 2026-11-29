# `__legacy__`

Code waiting to migrate into a brick or to die.

It is empty today. At the quiet window, right after the old `spwn` binary is deleted, one scripted commit places every tree of today's code that is still alive here: `machines/`, what is left of `packages/`, `apps/gate/`, `catalog/`. What the deletion of the old binary removes is deleted, never moved. From then on a folder leaves this one by migrating into the brick whose `brick.yaml` lists it under `today:`, and `git ls-files __legacy__ | wc -l` is the meter of the migration.

[The target architecture](../docs/concepts/target-architecture.md) says how a thing migrates.
