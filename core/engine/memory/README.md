# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

## Owns

- [Composition](composition.ts) supplies the shelf the program's stores share.
- The [SQLite adapter](internal/infrastructure/sqlite/) opens the database and
  checks rows, structure and the recorded version.
- [Release steps](internal/domain/releases.ts) describe the path between versions.

## Never

- Invents a document's meaning. The owner declares a [store](../../kernel/record/README.md)
  and what may be refilled.
- Advances an older database without first making a copy.

## What must a change to stored data prove?

Inspect the [forward path](internal/infrastructure/sqlite/forward.ts).
It takes a copy beside the database before applying release steps.
A completed copy is `memory.db.shape-<stamp>.<UTC>.bak`. An interruption
can leave a `.filling` file instead. Do not rely on that file for recovery.
The steps run synchronously in a transaction and the shape is checked again.

[Opening](internal/infrastructure/sqlite/stamp.ts) refuses an unfamiliar
shape with `memory.other-shape`. Keep the database and any copies intact
until you establish which release can read them. Changing the stamp alone
does not migrate the rows.

Use [fresh databases](specs/memory/fresh/), [books](specs/memory/books/) and
[stamps](specs/memory/stamps/) to exercise the change.
Run `make memory-released` to compare the current stamp with the release ledger.

## What does reset erase?

- A [dump](contract/memory.ts) reads rows for inspection. It can contain private
  records. It leaves them in place.
- A normal `spwn reset` asks for `--confirm reset` and empties refillable
  stores. Kept records such as the journal and rule switches remain.
- **`--fresh` also clears kept and unrecognized stores**, including machine
  records, grants and pairings. [Fresh reset](internal/application/memory.ts)
  asks the configured vault to forget the channel's keychain items first.
  A refusal there stops the database reset. An interruption between the two
  can leave records for values already removed. Preferences and machine
  disks stay in place.
