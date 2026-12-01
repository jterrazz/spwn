---
name: storage
description: See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.
---

# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## storage show

Read what a machine's disk holds and has free, what its tools can rebuild, and what the host keeps of its images.

```sh
spwn-next storage show dev
```

Usage: `spwn-next storage show [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## storage free

Free what a machine can rebuild, and answer what is free after.

```sh
spwn-next storage free dev --yes
```

Usage: `spwn-next storage free [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `storage.not-freed` (failed, exit 1): the machine did not let its caches go. Repair: check what holds them on the machine, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## storage erase

Erase what one plugin keeps in the home of This Mac, back to nothing, once its name is typed again.

```sh
spwn-next storage erase 'This Mac' npm --confirm npm
```

Usage: `spwn-next storage erase <plugin> [--on <machine>] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: the plugin whose data is erased
- `--confirm`: type `<plugin>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.no-data` (not-found, exit 2): the plugin keeps nothing in the home that an erase takes. Repair: name a plugin whose data the Storage page shows.
- `storage.linked` (refused, exit 2): a folder the erase or the move takes, or one on its way, is a link, which may lead out of the home, so nothing changed. Repair: remove the link yourself, then run it again.
- `storage.no-home` (refused, exit 2): the files of a home are erased and moved on This Mac alone. Repair: run it for This Mac.
- `storage.not-erased` (failed, exit 1): the folder could not be erased whole. Repair: check what holds it, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## storage move

Move the folder a plugin left in the home of This Mac to where its tool says it keeps it now, once its name is typed again.

```sh
spwn-next storage move 'This Mac' npm --confirm npm
```

Usage: `spwn-next storage move <plugin> [--on <machine>] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: the plugin whose folder is moved
- `--confirm`: type `<plugin>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `storage.not-misplaced` (not-found, exit 2): the plugin left no folder in the home that its tool now keeps elsewhere. Repair: set where the tool keeps its folder in its own settings first, then run it again.
- `storage.linked` (refused, exit 2): a folder the erase or the move takes, or one on its way, is a link, which may lead out of the home, so nothing changed. Repair: remove the link yourself, then run it again.
- `storage.no-home` (refused, exit 2): the files of a home are erased and moved on This Mac alone. Repair: run it for This Mac.
- `storage.unsaid` (failed, exit 1): the tool's settings do not say where it keeps its folder now as a path below the home, so nothing moved. Repair: set the place in the tool's settings as a path below the home, then run it again.
- `storage.held` (refused, exit 2): something is already where the tool keeps its folder now, which a move never replaces, so nothing moved. Repair: move or erase what is there yourself, then run it again.
- `storage.not-moved` (failed, exit 1): the folder could not be moved whole, and what did not land is still where it was. Repair: check the free space and what holds the folder, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
