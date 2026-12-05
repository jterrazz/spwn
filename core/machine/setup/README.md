# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

## Contract

- Owns: the name a machine takes, its identity on first run, and the report of what the first run did.
- Imports: `core/kernel`, `core/extension`, and `machine` through its contract.
- Imported by: `engine`, which composes it.
- For an extension: nothing.
