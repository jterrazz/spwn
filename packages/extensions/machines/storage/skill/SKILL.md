---
name: storage
description: See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.
---

# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## storage show

Read what a machine's disk holds and has free, what its tools can rebuild, and what the images of this host take.

```sh
spwn-next storage show dev
```

Usage: `spwn-next storage show [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `storage.machine-off` (refused, exit 2): the machine is stopped, so nothing of it could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `storage.machine-unmade` (refused, exit 2): the machine is not made yet, so nothing of it could be read and nothing changed. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## storage free

Free what a machine can rebuild, and answer what is free after.

```sh
spwn-next storage free --on dev --yes
```

Usage: `spwn-next storage free [--on <machine>] [--folder <folder>] [--plan] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--folder`: the one folder of the home to empty, `.cache`, which every program of the user shares, or `images` for the fetched images nothing uses on This Mac, which empties nothing until one is typed
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `storage.unreadable` (failed, exit 1): the disk of the machine, or the folder of its images, could not be read. Repair: check that the machine is running, then run it again.
- `storage.machine-off` (refused, exit 2): the machine is stopped, so nothing of it could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `storage.machine-unmade` (refused, exit 2): the machine is not made yet, so nothing of it could be read and nothing changed. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `storage.not-freed` (failed, exit 1): a cache folder was not cleared whole, so no space is said freed. Repair: check each folder it names on the machine, then run it again.
- `storage.home-cache` (refused, exit 2): --folder takes .cache, or images on This Mac, where a free empties nothing until its owner types one, never on a yes alone. Repair: run it again with --folder .cache and --yes to empty .cache whole, or with --folder images and --yes to delete the fetched images nothing uses. On another machine, leave --folder out to empty every folder the question names.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## storage erase

Erase what one plugin keeps in the home of the machine, back to nothing, once its name is typed again.

```sh
spwn-next storage erase npm --confirm npm
```

Usage: `spwn-next storage erase <plugin> [--on <machine>] [--plan] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: the plugin whose data is erased
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<plugin>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `storage.no-data` (not-found, exit 2): the plugin keeps nothing in the home that an erase takes. Repair: name a plugin whose data the Storage page shows.
- `storage.machine-off` (refused, exit 2): the machine is stopped, so nothing of it could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `storage.machine-unmade` (refused, exit 2): the machine is not made yet, so nothing of it could be read and nothing changed. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `storage.linked` (refused, exit 2): Spwn could not verify that the folder and its parents are free of links, so nothing changed. Repair: check that the machine is reachable and the path is readable and contains no links before retrying.
- `storage.no-home` (refused, exit 2): the home of the machine could not be opened, so nothing changed. Repair: check that the machine is running, then run it again.
- `storage.untold` (refused, exit 2): the disk does not say when the folder was made, so Spwn cannot tell it from another put at its place, and nothing was erased. Repair: look at the folder, then erase it by hand.
- `storage.other-spelling` (refused, exit 2): this disk ignores letter case, and the folder found there is not spelled as the one this erase takes, so it may be your own and nothing was erased. Repair: look at the folder found. If it is the one to erase, rename it to the name expected or delete it yourself, then run it again.
- `storage.replaced` (refused, exit 2): another folder took the place of the one Spwn was about to erase, so it was left there. Repair: look at what is there now, then run it again.
- `storage.not-erased` (failed, exit 1): the folder could not be erased whole. Repair: check what holds it, then run it again.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## storage move

Move the folder a plugin left in the home of the machine to where its tool says it keeps it now, once its name is typed again.

```sh
spwn-next storage move npm --confirm npm
```

Usage: `spwn-next storage move <plugin> [--on <machine>] [--plan] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: the plugin whose folder is moved
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<plugin>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `storage.not-misplaced` (not-found, exit 2): Spwn found no folder it can move for this plugin. Repair: only npm supports moving data. Check that .npm exists and that .npmrc sets cache to a separate folder under the home.
- `storage.machine-off` (refused, exit 2): the machine is stopped, so nothing of it could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `storage.machine-unmade` (refused, exit 2): the machine is not made yet, so nothing of it could be read and nothing changed. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `storage.linked` (refused, exit 2): Spwn could not verify that the folder and its parents are free of links, so nothing changed. Repair: check that the machine is reachable and the path is readable and contains no links before retrying.
- `storage.no-home` (refused, exit 2): the home of the machine could not be opened, so nothing changed. Repair: check that the machine is running, then run it again.
- `storage.unsaid` (failed, exit 1): the tool's settings do not say where it keeps its folder now as a path below the home, so nothing moved. Repair: set the place in the tool's settings as a path below the home, then run it again.
- `storage.held` (refused, exit 2): something is already where the tool keeps its folder now, which a move never replaces, so nothing moved. Repair: move or erase what is there yourself, then run it again.
- `storage.not-moved` (failed, exit 1): the folder could not be moved whole, and what did not land is still where it was. Repair: put right what the cause above names, such as too little free space or a program that holds the folder, then run it again.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
