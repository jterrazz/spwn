# core/machine

The Machine core: a machine and what it is made of, standing on the engine.

| Brick         | Status  | Is                                                                                       |
| ------------- | ------- | ---------------------------------------------------------------------------------------- |
| `machine`     | living  | the fleet: list, read with its pages, start, delete, watch; a command run on one         |
| `setting`     | living  | the named values of a machine, set, read and taken back                                  |
| `machinefile` | living  | the file that says what a machine should be: its keys ordered, planned, applied, updated |
| `overview`    | living  | one read of everything a machine needs from its owner; the core's own tab                |
| `hypervisor`  | living  | the closed contract of what runs a virtual machine, and the proof of lockdown            |
| `image`       | outline | the images a virtual machine is born from                                                |
| `app`         | outline | the software installed on a machine, by the method its store entry names                 |
| `setup`       | outline | the first run on a machine                                                               |

## Owns

- The machine, and every noun a machine has with no extension added.

## Never

- A feature the product can lose: it is an extension, in `extensions/`.
- The name of an extension, in code, in a test or in a sentence: the proofs here use the specimen.
- A noun of an agent: `core/agent`, a draft (`__drafts__/outline/core/agent`).
- The holding of the parts, the configuration, the permissions, the memory: they are the engine's, in `core/engine`, which this space stands on.
- Its own composition: `__legacy__/go/core/core.go` hands its bricks to the engine.
