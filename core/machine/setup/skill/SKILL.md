---
name: setup
description: The first run on a machine, which names it and prepares the folders the program keeps its files in.
---

# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## setup init

Make this computer known to Spwn, safe to run again: it names it and prepares Spwn's folders.

```sh
spwn-next init --name macbook
```

Usage: `spwn-next setup init [--name <name>] [--plan] [--json]`

- `--name`: the name of this Mac, as other devices will see it; the one it has is kept when it is left out
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `setup.unnamed` (refused, exit 2): this Mac has no name yet, and none was given. Repair: give it one with spwn init --name <name>.
- `setup.bad-name` (refused, exit 2): a name of this Mac is 1 to 64 characters, with no control character and no invisible mark. Repair: give a name like "MacBook" or "Mac Mini" with --name.
- `setup.this-mac` (refused, exit 2): This Mac is the word every Mac is called by on its own, so no Mac takes it as its name. Repair: give this Mac a name of its own, like "MacBook" or "Mac Mini", with --name.
- `setup.name-taken` (refused, exit 2): a machine of yours already holds that name or id. Repair: give this Mac a name no machine of yours holds, like "MacBook" or "Mac Mini", with --name.
- `setup.no-home` (refused, exit 2): the home of this account is not an absolute path written clean, so the program has no folder of data. Repair: run it from an account whose HOME is an absolute path.
