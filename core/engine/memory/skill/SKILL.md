---
name: memory
description: What the engine remembers, in one embedded database file: each row a document read by its one description.
---

# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## memory dump

Print what the program remembers, as sorted text: every document of every store.

```sh
spwn-next memory dump --store machine.machines
```

Usage: `spwn-next memory dump [--store <store>] [--json]`

- `--store`: one store of the memory, by its name

When it fails:

- `memory.no-store` (not-found, exit 2): the memory keeps no store of that name. Repair: print the whole memory to read the name of each store.
- `memory.closed` (failed, exit 1): the memory is not open: only the engine opens it, once it holds its folder. Repair: open Spwn, then ask again.

## memory reset

Empty what the program can fill again by itself, and nothing only the owner can redo.

```sh
spwn-next reset --confirm reset
```

Usage: `spwn-next memory reset [--confirm reset] [--json]`

- `--confirm`: type `reset` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `memory.closed` (failed, exit 1): the memory is not open: only the engine opens it, once it holds its folder. Repair: open Spwn, then ask again.
