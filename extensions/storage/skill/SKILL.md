---
name: storage
description: See what a machine keeps, free what it can rebuild, and erase what the home of This Mac keeps.
---

# storage

See what a machine keeps, free what it can rebuild, and erase what the home of This Mac keeps.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## storage show

Read what a machine's disk holds and has free, what its tools can rebuild, and what the host keeps of its images.

```sh
spwn-next storage show dev
```

Usage: `spwn-next storage show <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## storage free

Free what a machine can rebuild, and answer what is free after.

```sh
spwn-next storage free dev --yes
```

Usage: `spwn-next storage free <machine> [--yes] [--json]`

- `<machine>`: the machine
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `storage.not-freed` (failed, exit 1): the machine did not let its caches go. Repair: check what holds them on the machine, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## storage erase

Erase what one plugin keeps in the home of This Mac, back to nothing, once its name is typed again.

```sh
spwn-next storage erase 'This Mac' npm --confirm npm
```

Usage: `spwn-next storage erase <machine> <plugin> [--confirm <plugin>] [--json]`

- `<machine>`: the machine
- `<plugin>`: the plugin whose data is erased
- `--confirm`: type `<plugin>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.no-data` (not-found, exit 2): the plugin keeps nothing in the home that an erase takes. Repair: name a plugin whose data the Storage page shows.
- `storage.linked` (refused, exit 2): a folder the erase takes, or one on its way, is a link, which may lead out of the home, so nothing was erased. Repair: remove the link yourself, then run it again.
- `storage.no-home` (refused, exit 2): the files of a home are erased and moved on This Mac alone. Repair: run it for This Mac.
- `storage.not-erased` (failed, exit 1): the folder could not be erased whole. Repair: check what holds it, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
