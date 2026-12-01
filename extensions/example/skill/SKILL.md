---
name: example
description: The smallest extension that gives one of everything.
---

# example

The smallest extension that gives one of everything.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## example read

Read the word of welcome of a machine, beside the greeting the specimen ships.

```sh
spwn-next example read dev
```

Usage: `spwn-next example read [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `example.unanswered` (failed, exit 1): the machine did not answer the specimen. Repair: check that the machine is running, then read again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
