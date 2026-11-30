---
name: storage
description: See what a machine keeps, and free what it can rebuild.
---

# storage

See what a machine keeps, and free what it can rebuild.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## storage show

Read what a machine's disk holds and has free, what its tools can rebuild, and what the host keeps of its images.

```sh
spwn-next storage show dev
```

Usage: `spwn-next storage show [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## storage free

Free what a machine can rebuild, and answer what is free after.

```sh
spwn-next storage free dev --yes
```

Usage: `spwn-next storage free [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `storage.not-freed` (failed, exit 1): the machine did not let its caches go. Repair: check what holds them on the machine, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
