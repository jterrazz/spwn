---
name: activity
description: See how hard a machine works, now and over the last hours.
---

# activity

See how hard a machine works, now and over the last hours.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## activity show

Read how hard a machine works over a span of its samples: how busy it is, its memory, its disk and how fast it writes and receives, with the samples.

```sh
spwn-next activity show --on dev --span 1h
```

Usage: `spwn-next activity show [--on <machine>] [--span <span>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--span`: the span read back from the newest sample: 6m, 1h or 24h

When it fails:

- `activity.unreadable` (failed, exit 1): the samples kept of the machine could not be read. Repair: run `spwn reset --plan` to read what a reset empties, then `spwn reset`: the samples start again, and no machine is touched.
- `activity.unknown-span` (refused, exit 2): the span asked is none of 6m, 1h and 24h. Repair: ask one of 6m, 1h and 24h.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## activity cause

Say which programs overload a machine, at most three by name, or why none is named. The machine is read only when it is overloaded, once per sample.

```sh
spwn-next activity cause --on dev
```

Usage: `spwn-next activity cause [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `activity.unreadable` (failed, exit 1): the samples kept of the machine could not be read. Repair: run `spwn reset --plan` to read what a reset empties, then `spwn reset`: the samples start again, and no machine is touched.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
