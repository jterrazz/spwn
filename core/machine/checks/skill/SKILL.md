---
name: checks
description: The last checks of each machine, read on demand.
---

# checks

The last checks of each machine, read on demand.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## checks run

Read every check the machine expects, or just one by name. Nothing on it changes.

```sh
spwn-next checks run --on dev --only filevault
```

Usage: `spwn-next checks run [--on <machine>] [--only <only>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--only`: read just this check by name

When it fails:

- `checks.no-check` (refused, exit 2): the machine expects no check of that name. Repair: give the name of a check the machine expects, or leave out --only to read them all.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## checks list

Show the last checks of each machine and when each was read, without running any.

```sh
spwn-next checks list
```

Usage: `spwn-next checks list [--json]`
