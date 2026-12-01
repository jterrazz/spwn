---
name: activity
description: See how hard a machine works, now and over the last hours.
---

# activity

See how hard a machine works, now and over the last hours.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## activity show

Read how hard a machine works over a span of its samples: how busy it is, its memory, its disk and how fast it writes and receives, with the samples.

```sh
spwn-next activity show dev --span 1h
```

Usage: `spwn-next activity show [--on <machine>] [--span <span>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--span`: the span read back from the newest sample: 6m, 1h or 24h

When it fails:

- `activity.unreadable` (failed, exit 1): the samples kept of the machine could not be read. Repair: run it again, and report it if it stays unread: what was kept is not what this build keeps.
- `activity.unknown-span` (refused, exit 2): the span asked is none of 6m, 1h and 24h. Repair: ask one of 6m, 1h and 24h.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
