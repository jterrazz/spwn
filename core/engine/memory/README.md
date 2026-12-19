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
A copy still being written has a separate name. The steps run synchronously in
a transaction and the shape is checked again.

Use [fresh databases](specs/memory/fresh/), [books](specs/memory/books/) and
[stamps](specs/memory/stamps/) to exercise the change.
Run `make memory-released` to compare the current stamp with the release ledger.
