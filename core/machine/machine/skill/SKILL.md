---
name: machine
description: A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.
---

# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## machine list

List the machines of this host, and the state of each.

```sh
spwn machine list
```

Usage: `spwn machine list [--json]`

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machine list` answers, then run it again.

## machine read

Read one machine: its state, and every tab this build shows for it.

```sh
spwn machine read dev
```

Usage: `spwn machine read <name> [--json]`

- `<name>`: the machine

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `dev` or `build-2`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machine list` answers, then run it again.

## machine start

Start a machine that is stopped.

```sh
spwn machine start dev
```

Usage: `spwn machine start <name> [--json]`

- `<name>`: the machine

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `dev` or `build-2`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `machine.already-running` (refused, exit 2): the machine is running, and a running machine cannot be started. Repair: nothing to do: it is up, and `machine list` shows it.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machine list` answers, then run it again.

## machine delete

Delete a machine and its disk, for good.

```sh
spwn machine delete dev --yes
```

Usage: `spwn machine delete <name> [--yes] [--json]`

- `<name>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `dev` or `build-2`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machine list` answers, then run it again.

## machine watch

Answer the fleet, then again each time a machine changes.

```sh
spwn machine watch
```

Usage: `spwn machine watch [--json]`

It keeps answering, the whole document again each time it changes, until it is interrupted.

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machine list` answers, then run it again.
