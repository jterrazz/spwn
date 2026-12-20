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

[Cleanup](forgotten.ts) treats rows keyed by one creation separately from
grants and dismissals that name a machine id. It skips those names when
the id is already in use again. The [engine](../../engine/engine/internal/application/reach.ts)
attempts each cleanup even if another fails.

The [record tests](__tests__/record.test.ts) exercise the boundary.
[Memory](../../engine/memory/README.md) provides the engine's shelf.
