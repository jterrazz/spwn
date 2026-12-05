# core/machine

The Machine core: a machine, what it is made of, and the engine that composes them and holds the extensions.

| Brick          | Status  | Is                                                                                           |
| -------------- | ------- | -------------------------------------------------------------------------------------------- |
| `machine`      | living  | the fleet: list, read with its tabs, start, delete, watch; a command run on one              |
| `setting`      | living  | the named values of a machine, set, read and taken back                                      |
| `machinefile`  | living  | the file that says what a machine should be: its keys ordered, planned, applied              |
| `overview`     | living  | one read of everything a machine needs from its owner; the core's own tab                    |
| `engine`       | living  | the Machine core as one thing: its bricks composed, the API honoured, the configuration read |
| `hypervisor`   | outline | the closed contract of what runs a virtual machine                                           |
| `image`        | outline | the images a virtual machine is born from                                                    |
| `provisioning` | outline | the one loop of plan, apply and drift over a Machinefile                                     |
| `app`          | outline | the software installed on a machine, by the method its store entry names                     |
| `permissions`  | outline | the consents the system of a machine gives the program                                       |
| `setup`        | outline | the first run on a machine                                                                   |

## Owns

- The machine, and every noun a machine has with no extension added.
- The composition of the Machine core, and the one place the configuration of the program is read.

## Never

- A feature the product can lose: it is an extension, in `extensions/`.
- The name of an extension, in code, in a test or in a sentence: the proofs here use the specimen.
- A noun of an agent: `core/agent`.
