---
name: setting
description: The settings of a machine, each one a named value that is set, read and taken back.
---

# setting

The settings of a machine, each one a named value that is set, read and taken back.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## settings set

Set a setting on a machine, and say what it did.

```sh
spwn-next settings set dev timezone utc
```

Usage: `spwn-next settings set <name> <value> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting
- `<value>`: the value it takes

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: declare it in the file of a plugin, `store/plugins/<name>.yaml`, under `settings`, or check the name.
- `settings.bad-value` (refused, exit 2): the setting does not take this value. Repair: give one of the values the setting declares.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check that the machine is running, then run it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## settings show

Read the value a setting has on a machine.

```sh
spwn-next settings show dev timezone
```

Usage: `spwn-next settings show <name> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: declare it in the file of a plugin, `store/plugins/<name>.yaml`, under `settings`, or check the name.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `settings set`.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## settings unset

Take a setting back from a machine, and say what was undone.

```sh
spwn-next settings unset dev timezone
```

Usage: `spwn-next settings unset <name> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: declare it in the file of a plugin, `store/plugins/<name>.yaml`, under `settings`, or check the name.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `settings set`.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check that the machine is running, then run it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
