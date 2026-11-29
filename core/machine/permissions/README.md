# permissions

The consents the system of a machine gives Spwn, each one checked and asked for.

## Contract

- Owns: the table of consents the program needs, whether each is given, and the way each is asked for.
- Imports: `core/kernel`, `core/extension`, and `machine` through its contract.
- Imported by: `engine`, which composes it.
- For an extension: nothing; the program is not granted its rights by something it may be built without.
