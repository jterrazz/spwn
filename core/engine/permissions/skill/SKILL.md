---
name: permissions
description: The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.
---

# permissions

The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## permissions list

List the permissions the program asks of this Mac: why each, whether it is required, how it stands.

```sh
spwn-next permissions list
```

Usage: `spwn-next permissions list [--json]`

## permissions ask

Ask this Mac for a permission: open the place of System Settings where its owner gives it.

```sh
spwn-next permissions ask "Local Network"
```

Usage: `spwn-next permissions ask <permission> [--json]`

- `<permission>`: the permission, by the name permissions list gives it

When it fails:

- `permissions.no-permission` (not-found, exit 2): the program asks this Mac for no permission of that name. Repair: run `spwn permissions list` to read the names.
- `permissions.already-granted` (refused, exit 2): this Mac gives the permission already. Repair: nothing to do: `spwn permissions list` shows it granted.
- `permissions.not-opened` (failed, exit 1): System Settings did not open on the place where the permission is given. Repair: open System Settings yourself, on the place `spwn permissions list` names, and give it there.
