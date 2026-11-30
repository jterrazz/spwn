---
name: engine
description: What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.
---

# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## engine status

Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.

```sh
spwn-next status
```

Usage: `spwn-next engine status [--json]`

## extensions list

List the extensions this build holds, and what each one adds.

```sh
spwn-next extensions list
```

Usage: `spwn-next extensions list [--json]`

## extensions show

Show one extension of this build, and what it adds.

```sh
spwn-next extensions show example
```

Usage: `spwn-next extensions show <extension> [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it

When it fails:

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `extensions list` to read the names.

## configuration show

Read how the program runs: every key each unit declares, its value, and the variable that sets it.

```sh
spwn-next configuration show
```

Usage: `spwn-next configuration show [--json]`

## engine beat

Run once, on a machine, every job the parts of the program do on the clock.

```sh
spwn-next engine beat dev
```

Usage: `spwn-next engine beat <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `engine.job-failed` (failed, exit 1): a job did not do its work on the machine; every other job was run. Repair: read what the job says, check that the machine is running, then wait for the next beat.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
