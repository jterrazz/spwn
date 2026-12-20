# record

A store of documents declared once, each document judged by its description before it is written and when it is read.

## Owns

- [Stores and books](record.ts). A declaration names the store, its document and
  whether it is kept or refillable. A book checks the document in both directions.
- Planning how keys move before the shelf writes rows.
- [Forgetting](forgotten.ts) and an [in-memory shelf for tests](process.ts) that lasts only for the process.

## Never

- Chooses the database or runs a migration on its own.
- Accepts an arbitrary document because it came from storage.

## What survives a write or reset?

The owning unit declares `<noun>.<store>`. Each part starts with a
lowercase letter followed by lowercase letters, digits or dashes.
A normal [reset](../../engine/memory/README.md) empties refillable stores
and preserves kept stores. The in-memory test shelf loses both on exit.

A shelf write is atomic on its own. `amend` reads and writes one row in
one operation. A failed change writes nothing. Listings sort keys by
UTF-8 bytes, first by store when listing several. A store owner supplies
the move for each affected key and document. A rekey across stores
applies every move or none. A failed move, a repeated store, two rows
landing on the same key or a row landing on a key that stays occupied
refuses the whole plan.

## What if a row is damaged?

A book refuses a new document that fails validation or yields no value.
`list` skips damaged rows and names their keys. `keys` still includes
them. `get`, `insert` and `amend` must read an existing row and can
fail on damage. `put` checks the replacement alone and can overwrite
a damaged row. `delete` need not decode the old value.

## What can deletion leave behind?

[Cleanup](forgotten.ts) uses `<id>@<creation time>`. A name, a bare id
or This Mac cannot identify a creation for removal. A machine deletion
asks the engine to remove rows keyed by that creation separately from
grants and dismissals that name a machine id. It skips those names when
the id is already in use again. The [engine](../../engine/engine/internal/application/reach.ts)
attempts each cleanup even if another fails. Cleanup spans several writes.
A failure can leave rows behind and produce a warning.

The [record tests](__tests__/record.test.ts) exercise the boundary.
[Memory](../../engine/memory/README.md) provides the engine's shelf.
