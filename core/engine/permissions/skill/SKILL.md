---
name: permissions
description: The consents the system of a machine gives Spwn, each one checked and asked for.
---

# permissions

The consents the system of a machine gives Spwn, each one checked and asked for.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## permissions list

List the permissions the program asks of a machine: why each, whether it is required, whether it is given.

```sh
spwn-next permissions list dev
```

Usage: `spwn-next permissions list <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `permissions.machine-failed` (failed, exit 1): the machine did not answer whether a permission is given, or did not open the place to give it. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## permissions ask

Ask a machine for a permission: open the place where its owner gives it.

```sh
spwn-next permissions ask dev accessibility
```

Usage: `spwn-next permissions ask <machine> <permission> [--json]`

- `<machine>`: the machine
- `<permission>`: the permission, by its name

When it fails:

- `permissions.no-permission` (not-found, exit 2): the program asks this machine for no permission of that name. Repair: run `permissions list <machine>` to read the names.
- `permissions.already-granted` (refused, exit 2): the machine gives this permission already. Repair: nothing to do: `permissions list <machine>` shows it given.
- `permissions.machine-failed` (failed, exit 1): the machine did not answer whether a permission is given, or did not open the place to give it. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
