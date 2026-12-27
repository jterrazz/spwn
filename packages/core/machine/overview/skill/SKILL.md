---
name: overview
description: One read of everything a machine needs from its owner.
---

# overview

One read of everything a machine needs from its owner.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## overview read

Read everything a machine needs from its owner, ranked, each need with its repair, and the line each page says of it.

```sh
spwn-next overview read dev
```

Usage: `spwn-next overview read [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## overview brief

Read the one line each page of the program says of a machine, for the overview and the menu bar.

```sh
spwn-next overview brief dev
```

Usage: `spwn-next overview brief [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
