# record

A store of documents declared once, each document judged by its description before it is written and when it is read.

## Owns

- `Store`: a name, `<noun>.<store>`; whether a reset keeps it or empties it; the one description its documents are read by.
- `Shelf`: the port an adapter answers with the rows of every store, each write atomic alone, an amend one step, a rekey of one key across several stores one step that moves every row or none, a list sorted by key.
- `Book`: one store read through its description. A document that does not fit is refused and nothing is written. A damaged row is skipped by a listing, which names it, and is never written over.
- `Process`, from `InProcess`: the shelf held in the memory of the process and lost with it, for the proofs of any brick that keeps a store, a primitive's included.

## Never

- A technology: the shelf of the program is the database of `core/engine/memory`, which holds the contract every shelf passes and proves `Process` passes it too.
- A store of its own: the brick that keeps one declares it.
