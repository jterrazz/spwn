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
- `settings.not-here-yet` (refused, exit 2): a setting that changes files would change this Mac's, which stay the released Spwn's until Spwn Next replaces it here. Repair: set it on a machine of the fleet, or once Spwn Next has replaced the released Spwn on this Mac.
- `settings.no-home` (failed, exit 1): the files of the machine's home have no door a block can be written through. Repair: set it again once the machine's home has a door; nothing was written.
- `settings.owners-block` (refused, exit 2): a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written. Repair: take the block out of the file, or set the value it holds, then set it again.
- `settings.deleted-block` (refused, exit 2): a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written. Repair: put the block back as Spwn wrote it, markers included, and set it again, or take the setting back with `settings unset` (from a Machinefile, `machinefile apply --remove` once the file no longer names it).
- `settings.damaged-block` (refused, exit 2): the markers of the setting's block in a file do not pair; nothing was written. Repair: mend the markers at the lines said, then set it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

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
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## settings unset

Take a setting back from a machine, and say what was undone.

```sh
spwn-next settings unset timezone --on dev --yes
```

Usage: `spwn-next settings unset <name> [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: declare it in the file of a plugin, `store/plugins/<name>.yaml`, under `settings`, or check the name.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: set it first with `settings set`.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check that the machine is running, then run it again.
- `settings.not-here-yet` (refused, exit 2): a setting that changes files would change this Mac's, which stay the released Spwn's until Spwn Next replaces it here. Repair: set it on a machine of the fleet, or once Spwn Next has replaced the released Spwn on this Mac.
- `settings.no-home` (failed, exit 1): the files of the machine's home have no door a block can be written through. Repair: set it again once the machine's home has a door; nothing was written.
- `settings.damaged-block` (refused, exit 2): the markers of the setting's block in a file do not pair; nothing was written. Repair: mend the markers at the lines said, then set it again.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the rights of the `.spwn/` and `store/` folders, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
