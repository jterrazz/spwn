---
name: activity
description: See how hard a machine works, now and over the last hours.
---

# activity

See how hard a machine works, now and over the last hours.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## activity show

Read how hard a machine works: at its last sample, at its peak and on average, with the samples kept.

```sh
spwn-next activity show dev
```

Usage: `spwn-next activity show <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `activity.unreadable` (failed, exit 1): the samples kept of the machine could not be read. Repair: run it again, and report it if it stays unread: what was kept is not what this build keeps.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
