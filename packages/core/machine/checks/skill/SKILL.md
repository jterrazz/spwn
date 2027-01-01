---
name: checks
description: The last checks of each machine, read on demand.
---

# checks

The last checks of each machine, read on demand.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## checks run

Read every check the machine expects, or just one by name. Nothing on it changes.

```sh
spwn-next checks run --on dev --only filevault
```

Usage: `spwn-next checks run [--on <machine>] [--only <only>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--only`: read just this check by name

When it fails:

- `checks.no-check` (refused, exit 2): the machine expects no check of that name. Repair: give the name of a check the machine expects, or leave out --only to read them all.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## checks list

Show the last checks of each machine and when each was read, without running any.

```sh
spwn-next checks list
```

Usage: `spwn-next checks list [--json]`

When it fails:

- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
