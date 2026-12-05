# store

Finds an entry of the store by its kind and its name, the repository of the owner first.

## Contract

- Owns: how an entry is found, read strictly and locked to a version; never an entry, which is data of the zone `store/`, nor what one means, which is its kind's owner's.
- Imports: `core/kernel`.
- Imported by: a program, which hands it to the units that own a kind; no brick.
