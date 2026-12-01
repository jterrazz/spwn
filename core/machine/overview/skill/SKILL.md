---
name: overview
description: One read of everything a machine needs from its owner.
---

# overview

One read of everything a machine needs from its owner.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## overview read

Read everything a machine needs from its owner, ranked, each need with its repair, and the line each page says of it.

```sh
spwn-next overview read dev
```

Usage: `spwn-next overview read [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## overview brief

Read the one line each page of the program says of a machine, for the overview and the menu bar.

```sh
spwn-next overview brief dev
```

Usage: `spwn-next overview brief [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
