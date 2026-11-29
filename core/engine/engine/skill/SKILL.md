---
name: engine
description: What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.
---

# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## engine extensions

List the extensions this build holds, and what each one adds.

```sh
spwn engine extensions
```

Usage: `spwn engine extensions [--json]`

## engine configuration

Read how the program runs: every key each unit declares, its value, and the variable that sets it.

```sh
spwn engine configuration
```

Usage: `spwn engine configuration [--json]`

## engine beat

Run once, on a machine, every job the parts of the program do on the clock.

```sh
spwn engine beat dev
```

Usage: `spwn engine beat <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `engine.job-failed` (failed, exit 1): a job did not do its work on the machine; every other job was run. Repair: read what the job says, check that the machine is running, then wait for the next beat.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.
