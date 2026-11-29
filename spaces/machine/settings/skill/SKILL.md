---
name: settings
description: The settings of a machine, each one read, applied and turned off by its declared effect.
---

# settings

The settings of a machine, each one read, applied and turned off by its declared effect.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## settings set

Set a setting on a machine, and say what it did.

```sh
spwn-next settings set dev timezone utc
```

Usage: `spwn-next settings set <machine> <name> <value> [--json]`

- `<machine>`: the machine
- `<name>`: the setting
- `<value>`: the value it takes

When it fails:

- `settings.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `settings.unknown-setting` (not-found, exit 2): no entry of the store and no effect of the program declares this setting. Repair: add `store/setting/<name>/entry.yaml`, or check the name.
- `settings.bad-value` (refused, exit 2): the setting does not take this value. Repair: give one of the values the setting declares.
- `settings.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.

## settings get

Read the value a setting has on a machine.

```sh
spwn-next settings get dev timezone
```

Usage: `spwn-next settings get <machine> <name> [--json]`

- `<machine>`: the machine
- `<name>`: the setting

When it fails:

- `settings.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `settings.unknown-setting` (not-found, exit 2): no entry of the store and no effect of the program declares this setting. Repair: add `store/setting/<name>/entry.yaml`, or check the name.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `settings set`.
- `settings.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
