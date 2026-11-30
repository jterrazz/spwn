# provisioning

Moves the plugins a Machinefile lists as far as their ranges allow, and brings a followed machine to its file every night.

## Contract

- Owns: `machinefile update`, and the nightly run of a followed machine, whose hour `machinefile follow --nightly` will set.
- Imports: `core/kernel`, `core/extension`, and `machinefile`, `machine`, `setting` and `plugin` through their contracts.
- Imported by: `engine`, which composes it.
- Never: plan, apply, compare or follow a file: `machinefile` does, and this brick asks it.
