---
name: machines
description: The fleet, every Mac and its virtual machines, created, started, stopped and deleted.
---

# machines

The fleet, every Mac and its virtual machines, created, started, stopped and deleted.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## machines list

List the machines of this host, and the state of each.

```sh
spwn-next machines list
```

Usage: `spwn-next machines list [--json]`


When it fails:

- `machines.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines start

Start a machine that is stopped.

```sh
spwn-next machines start dev
```

Usage: `spwn-next machines start <name> [--json]`

- `<name>`: the machine

When it fails:

- `machines.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `dev` or `build-2`.
- `machines.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machines.already-running` (refused, exit 2): the machine is running, and a running machine cannot be started. Repair: nothing to do: it is up, and `machines list` shows it.
- `machines.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines delete

Delete a machine and its disk, for good.

```sh
spwn-next machines delete dev --yes
```

Usage: `spwn-next machines delete <name> [--yes] [--json]`

- `<name>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machines.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `dev` or `build-2`.
- `machines.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machines.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines watch

Answer the fleet, then again each time a machine changes.

```sh
spwn-next machines watch
```

Usage: `spwn-next machines watch [--json]`


It keeps answering, the whole document again each time it changes, until it is interrupted.

When it fails:

- `machines.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.
