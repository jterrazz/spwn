# library

Reads a source of documents as a tree: its one layout check, which source wins a name, and the report of what is shadowed.

## Contract

- Owns: how a document is found by its kind and its name, the repository of the owner first, read strictly and locked to a version; never a document, which is data of the zone `store/`, nor what one means, which is its kind's owner's.
- Imports: `core/kernel`.
- Imported by: a program, which hands it to the units that own a kind; no brick.

The Library is everything that sets the program up, as files; `store/` is the source that ships with it.
