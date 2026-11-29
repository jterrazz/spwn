# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

## Contract

- Owns: the one SQLite file of the engine and its one table, `(store, key, document)`; the reading and the writing of a row, each document judged by its description of the kernel's `schema`, with no column written by hand; `memory.dump`, which prints the whole memory as text, since it is no longer read by eye.
- Imports: `core/kernel`, for `call` and `schema`.
- Imported by: `engine`, which hands each brick the store it declared; `migrations`, which changes the documents between two shapes.
- For an extension: nothing new; a history an extension declares is kept here, behind the same handle.

What the owner writes by hand stays a file: his preferences, his Machinefiles. What only the engine writes moves here: the machines it knows, the pairings, the grants, the ledger of what was installed, the journal.

A store that holds what only the owner can redo is a record, and the brick that keeps it names it under `records` in its declaration: one name, one owner, so each document of the memory the program had before has one place to go the day it is read.

```text
spwn memory dump
```

Nothing of this is written yet, and the module requires no driver: one is chosen after a measured build, and the first store to live on it is the ledger.
