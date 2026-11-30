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

Make a machine from an image of this Mac, stopped, kept unless it is a throwaway.

```sh
spwn-next machines create dev --image base-ubuntu --disk 100G
```

Usage: `spwn-next machines create <name> [--image <image>] [--ephemeral] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--mount <mount>] [--json]`

- `<name>`: the new machine
- `--image`: the image it is made from, an image of this Mac
- `--ephemeral`: a throwaway machine: machines cleanup deletes it once stopped
- `--cpus`: processors; the image's when left out
- `--memory`: memory, like 8G; the image's when left out
- `--disk`: disk, like 256G, never under the image's; the image's when left out
- `--mount`: folders of your home it shares at each start, by their path from it, apart by commas, like code/app,notes; never the home whole, a link, nor a folder of keys or of Spwn

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.bad-mount` (refused, exit 2): a folder to share is not a folder of your home named by its path from it: the home whole, a path that climbs, a link, a folder not there, a folder of keys, of the Mac's own data or of Spwn, or one above them, or two folders of one last name. Repair: name a folder inside your home by its path from it, like `code/app`.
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
- `machine.unlocked` (failed, exit 1): the machine was not read locked down behind the Mac: it printed another host key than the one its first lockdown pinned, or its lockdown did not end, so it was stopped and never put on the network. Repair: delete it with `machines delete <machine> --confirm <machine>`, then make it again.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.unreached` (failed, exit 1): this Mac's key could not be put in for the machine's user admin, the machine could not be reached under the host key pinned for it by that key, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `machines start <machine>`; when it fails again, the words after its name say why.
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
spwn-next machines delete dev --confirm dev
```

Usage: `spwn-next machines delete <name> [--confirm <name>] [--json]`

- `<name>`: the machine
- `--confirm`: type `<name>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `machines stop <machine>`, then delete it.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines edit

Rename or resize a stopped machine: its name, its processors, its memory, its disk, which only grows.

```sh
spwn-next machines edit dev --memory 16G
```

Usage: `spwn-next machines edit <machine> [--name <name>] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--json]`

- `<machine>`: the machine
- `--name`: its new name, which no machine holds; unchanged when left out
- `--cpus`: processors; unchanged when left out
- `--memory`: memory, like 16G; unchanged when left out
- `--disk`: disk, like 300G; it only grows

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.taken` (refused, exit 2): a machine of that name is there already, so none is made over it. Repair: name the new machine another way, or delete the one there first.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `machines stop <machine>`, then delete it.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines restart

Stop a machine by its own shutdown, then start it again.

```sh
spwn-next machines restart dev --yes
```

Usage: `spwn-next machines restart <machine> [--yes] [--json]`

- `<machine>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.two-macs` (refused, exit 2): two machines running macOS already run on this Mac, and macOS runs two at most. Repair: stop one of the two named, then start it again.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines cleanup

Delete every throwaway machine that is stopped, or only those named, and name the ones that run, which stay.

```sh
spwn-next machines cleanup --yes
```

Usage: `spwn-next machines cleanup [<machine>] [--yes] [--json]`

- `<machine>`: only this throwaway
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.kept` (refused, exit 2): the machine named is kept, not a throwaway, and a cleanup deletes throwaways alone. Repair: delete it by its name with `machines delete <machine> --confirm <machine>`, or name only throwaways.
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

## machines logs

Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.

```sh
spwn-next machines logs dev --lines 50
```

Usage: `spwn-next machines logs <machine> [--lines <lines>] [--json]`

- `<machine>`: the machine
- `--lines`: how many lines from the end, of its console and of what ran it each; 200 when left out, 0 is all

When it fails:

- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.bad-lines` (refused, exit 2): the lines asked are not a whole number from 0 to 10000. Repair: ask like `--lines 50`, or `--lines 0` for every line.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines cp

Copy a file or a folder between this Mac and a machine, or between two machines; never over a file unless it is asked.

```sh
spwn-next machines cp ./report.pdf build:~/Documents/
```

Usage: `spwn-next machines cp <source> <destination> [--overwrite] [--json]`

- `<source>`: what is copied: a file or a folder of this Mac, by its path, or of a machine, as <machine>:<path>
- `<destination>`: where it goes: a path of this Mac or <machine>:<path>; a folder there takes it under its own name
- `--overwrite`: replace what is already at the destination, a file or a folder, whole: a folder is never merged into the one there

When it fails:

- `machine.bad-path` (refused, exit 2): a path of this Mac is outside your home, the home whole, a link, or under a folder whose name starts with a dot or Library at its top, where keys and the files of each Spwn live; or a path names no machine, nothing there, or a folder that holds a link, a device, or more than a copy carries. Repair: copy a file or a folder of your home, like ~/Documents/report.pdf, to or from <machine>:<path>.
- `machine.bad-name` (refused, exit 2): the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`. Repair: name it like `dev` or `build-2`, or `This Mac` for the computer itself.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `machines start <machine>`, then run it again.
- `machine.exists` (refused, exit 2): a file or a folder is already at the destination, and a copy never writes over one unless it is asked. Repair: name another destination, or copy again with --overwrite to replace it.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.unreached` (failed, exit 1): this Mac's key could not be put in for the machine's user admin, the machine could not be reached under the host key pinned for it by that key, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `machines start <machine>`; when it fails again, the words after its name say why.
- `machine.released` (refused, exit 2): this machine is still run by the released Spwn. Repair: do it from the released Spwn, which runs the machines of this Mac.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.
