# provisioning

Moves the plugins a Machinefile lists as far as their ranges allow.

## Contract

- Owns: `machinefile update`.
- Imports: `core/kernel`, `core/extension`, and `machinefile`, `machine`, `setting` and `plugin` through their contracts.
- Imported by: `engine`, which composes it.
- Never: plan, apply, compare or follow a file, nor the nightly update of a followed machine: `machinefile` does, and this brick asks it.
