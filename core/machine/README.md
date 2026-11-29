# core/machine

The Machine core: a machine, what it is made of, and the engine that composes them and holds the extensions.

| Brick                                                       | State | Is                                                                                           |
| ----------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------- |
| `machine`                                                   | live  | the fleet: list, read with its tabs, start, delete, watch; a command run on one              |
| `setting`                                                   | live  | the named values of a machine, set, read and taken back                                      |
| `machinefile`                                               | live  | the file that says what a machine should be: its keys ordered, planned, applied              |
| `overview`                                                  | live  | one read of everything a machine needs from its owner; the core's own tab                    |
| `engine`                                                    | live  | the Machine core as one thing: its bricks composed, the API honoured, the configuration read |
| `hypervisor`, `image`, `provisioning`, `app`, `permissions` | empty | declared, with their purpose and what they never do                                          |

## Owns

- The machine, and every noun a machine has with no extension added.
- The composition of the Machine core, and the one place the configuration of the program is read.

## Never

- A feature the product can lose: it is an extension, in `extensions/`.
- The name of an extension, in code, in a test or in a sentence: the proofs here use the specimen.
- A noun of an agent: `core/agent`.
