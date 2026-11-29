---
name: setting
description: The settings of a machine, each one a named value that is set, read and taken back.
---

# setting

The settings of a machine, each one a named value that is set, read and taken back.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## setting set

Set a setting on a machine, and say what it did.

```sh
spwn-next setting set dev timezone utc
```

Usage: `spwn-next setting set <machine> <name> <value> [--json]`

- `<machine>`: the machine
- `<name>`: the setting
- `<value>`: the value it takes

When it fails:

- `setting.unknown-setting` (not-found, exit 2): no entry of the store and no part of the program declares this setting. Repair: add `store/setting/<name>/entry.yaml`, or check the name.
- `setting.bad-value` (refused, exit 2): the setting does not take this value. Repair: give one of the values the setting declares.
- `setting.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check that the machine is running, then run it again.
- `setting.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.

## setting get

Read the value a setting has on a machine.

```sh
spwn-next setting get dev timezone
```

Usage: `spwn-next setting get <machine> <name> [--json]`

- `<machine>`: the machine
- `<name>`: the setting

When it fails:

- `setting.unknown-setting` (not-found, exit 2): no entry of the store and no part of the program declares this setting. Repair: add `store/setting/<name>/entry.yaml`, or check the name.
- `setting.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `setting set`.
- `setting.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.

## setting unset

Take a setting back from a machine, and say what was undone.

```sh
spwn-next setting unset dev timezone
```

Usage: `spwn-next setting unset <machine> <name> [--json]`

- `<machine>`: the machine
- `<name>`: the setting

When it fails:

- `setting.unknown-setting` (not-found, exit 2): no entry of the store and no part of the program declares this setting. Repair: add `store/setting/<name>/entry.yaml`, or check the name.
- `setting.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `setting set`.
- `setting.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check that the machine is running, then run it again.
- `setting.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.
