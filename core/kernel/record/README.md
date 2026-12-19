# record

A store of documents declared once, each document judged by its description before it is written and when it is read.

## Owns

- [Stores and books](record.ts). A declaration names the store, its document and
  whether it is kept or refillable. A book checks the document in both directions.
- Planning how keys move before the shelf writes rows.
- [Forgetting](forgotten.ts) and [process coordination](process.ts) shared by stores.

## Never

- Chooses the database or runs a migration on its own.
- Accepts an arbitrary document because it came from storage.

The [record tests](__tests__/record.test.ts) exercise the boundary.
[Memory](../../engine/memory/README.md) provides the engine's shelf.
