---
name: navigation
description: The tree of the machines and of each machine, and the read of one page, built from what every part gave.
---

# navigation

The tree of the machines and of each machine, and the read of one page, built from what every part gave.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## navigation read

Read the tree of the machines and of each machine, built from what every part of the program gave.

```sh
spwn-next navigation read
```

Usage: `spwn-next navigation read [--json]`

When it fails:

- `navigation.unlisted` (failed, exit 1): the tree built from what the parts gave is not sound. Repair: report it: a page of this build has no title or no name.

## pages list

List every page this build can read, by the name an entry of the tree opens.

```sh
spwn-next pages list
```

Usage: `spwn-next pages list [--json]`

When it fails:

- `navigation.fleet-unread` (failed, exit 1): the machines could not be listed, so no page of a machine could be named. Repair: run `spwn machines list` to read why, then list the pages again.

## pages read

Read one page of blocks: the call of its part is asked, and its presenter folds the answer into a document.

```sh
spwn-next pages read machine/dev/example
```

Usage: `spwn-next pages read <page> [--span <span>] [--scope <scope>] [--json]`

- `<page>`: the name an entry of the tree opens
- `--span`: the span the page is read over, one its document offers
- `--scope`: for a page of every machine: all, or the name of one machine

When it fails:

- `navigation.unsound` (failed, exit 1): a part of the program answered a page that is no sound document. Repair: report it: the presenter of that page owes a document its pattern holds.
