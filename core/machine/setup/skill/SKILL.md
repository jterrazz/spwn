---
name: setup
description: The first run on a machine, which names it and prepares the folders the program keeps its files in.
---

# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## setup init

Make this computer known to Spwn, safe to run again: it names it and prepares Spwn's folders.

```sh
spwn-next init --name macbook
```

Usage: `spwn-next setup init [--name <name>] [--plan] [--json]`

- `--name`: the name of this Mac, as other devices will see it; the one it has is kept when it is left out
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `setup.unnamed` (refused, exit 2): this Mac has no name yet, and none was given. Repair: give it one with spwn init --name <name>.
- `setup.bad-name` (refused, exit 2): a name is lowercase letters, digits and dashes, a letter first and no dash last, at most 63 of them. Repair: give a name like macbook or mac-mini with --name.
- `setup.declared` (refused, exit 2): the Machinefile this Mac follows gives its name under `preferences:`, and the file wins, which Spwn never rewrites. Repair: write the name in the file it follows, then apply it with spwn machinefile apply.
- `setup.no-home` (refused, exit 2): the home of this account is not an absolute path written clean, so the program has no folder of data. Repair: run it from an account whose HOME is an absolute path.
