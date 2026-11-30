---
name: machine
description: A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.
---

# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## machines list

List the machines of this host, and the state of each.

```sh
spwn-next machines list
```

Usage: `spwn-next machines list [--json]`

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines show

Read one machine: its state, and every page this build shows for it.

```sh
spwn-next machines show dev
```

Usage: `spwn-next machines show <name> [--json]`

- `<name>`: the machine

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines create

Make a machine from an image of this Mac, stopped.

```sh
spwn-next machines create dev --image base-ubuntu
```

Usage: `spwn-next machines create <name> [--image <image>] [--json]`

- `<name>`: the new machine
- `--image`: the image it is made from, an image of this Mac

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.taken` (refused, exit 2): a machine of that name is there already, so none is made over it. Repair: name the new machine another way, or delete the one there first.
- `machine.no-image` (not-found, exit 2): this Mac has no image of that name to make the machine from. Repair: name an image of this Mac.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines start

Start a machine that is stopped.

```sh
spwn-next machines start dev
```

Usage: `spwn-next machines start <name> [--json]`

- `<name>`: the machine

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.already-running` (refused, exit 2): the machine is running, and a running machine cannot be started. Repair: nothing to do: it is up, and `machines list` shows it.
- `machine.two-macs` (refused, exit 2): two machines running macOS already run on this Mac, and macOS runs two at most. Repair: stop one of the two named, then start it again.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines stop

Stop a machine that runs, its disk kept.

```sh
spwn-next machines stop dev --yes
```

Usage: `spwn-next machines stop <machine> [--yes] [--json]`

- `<machine>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines delete

Delete a machine and its disk, for good.

```sh
spwn-next machines delete dev --yes
```

Usage: `spwn-next machines delete <name> [--yes] [--json]`

- `<name>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `machines stop <machine>`, then delete it.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines watch

Answer the fleet, then again each time a machine changes.

```sh
spwn-next machines watch
```

Usage: `spwn-next machines watch [--json]`

It keeps answering, the whole document again each time it changes, until it is interrupted.

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.
