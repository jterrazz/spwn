---
name: memory
description: What the engine remembers, in one embedded database file: each row a document read by its one description.
---

# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## memory dump

Print what the program remembers, as sorted text: every document of every store.

```sh
spwn-next memory dump --store machine.machines
```

Usage: `spwn-next memory dump [--store <store>] [--json]`

- `--store`: one store of the memory, by its name

When it fails:

- `memory.no-store` (not-found, exit 2): the memory keeps no store of that name. Repair: omit --store to read all saved rows. For a specific store use its exact name, for example `spwn memory dump --store machine.machines`.
- `memory.closed` (failed, exit 1): the memory is not open: only the engine opens it, once it holds its folder. Repair: open Spwn, then ask again; if Spwn cannot open its memory, it says why and what to do as it starts.

## memory reset

Empty what the program can fill again by itself, and nothing only the owner can redo.

```sh
spwn-next reset --confirm reset
```

Usage: `spwn-next memory reset [--fresh] [--record <record>] [--plan] [--confirm reset] [--json]`

- `--fresh`: start fresh: empty the whole memory and take the items Spwn keeps in the keychain; the disks of your machines and your preferences stay
- `--record`: set one record that cannot be read aside, `<store>/<key>` as the refusal names it, and nothing else
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `reset` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `memory.closed` (failed, exit 1): the memory is not open: only the engine opens it, once it holds its folder. Repair: open Spwn, then ask again; if Spwn cannot open its memory, it says why and what to do as it starts.
- `memory.keychain-kept` (failed, exit 1): the keychain could not be reached, or did not let Spwn's items go, so nothing was emptied. Repair: unlock this Mac's keychain, or remove the items under the service named above in Keychain Access, then start fresh again.
- `memory.unsettled` (refused, exit 2): Spwn still holds something outside its memory, and only its record says how to take it back, so nothing was emptied. Repair: take back what is named above, then start fresh again. For a record that could not be read, run `spwn memory reset --record <record>` with the name in brackets, which sets that one alone aside.
- `memory.half-fresh` (failed, exit 1): Spwn's items are gone from the keychain, but its memory could not be emptied, so its records are still there. Repair: run the same fresh start again: it finishes what is left.
- `memory.no-record` (not-found, exit 2): no record that can be set aside alone is kept under that name, so nothing was changed. Repair: write the record as the refusal that names it does, `<store>/<key>`; one that no reset sets aside alone stays, so report it.
- `memory.readable` (refused, exit 2): the record can be read, and only one that cannot is set aside alone, so it was left. Repair: use the command of the extension that keeps it: it can still read the record and take back what it says.
- `memory.two-resets` (refused, exit 2): --fresh and --record are two different resets, so nothing was emptied. Repair: ask for one: `--record <record>` sets that record alone aside, `--fresh` empties everything.
