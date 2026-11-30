# core/kernel

The vocabulary every contract speaks and the machinery that derives a program from it, with no product noun.

| Brick           | Ring       | Gives                                                                                  |
| --------------- | ---------- | -------------------------------------------------------------------------------------- |
| `failure`       | vocabulary | `Mode`, one declared way to fail with its repair; `Error`; the exit status             |
| `confirmation`  | vocabulary | `Action`, what a call destroys; the word that lets it run                              |
| `configuration` | vocabulary | `Section`, how the program runs one unit; `Resolve`, once, from defaults, file, env    |
| `call`          | vocabulary | `Declaration`, the one statement of a call; `Bind`; `Ask`, one brick to another        |
| `secret`        | vocabulary | an outline: a value that is never printed, formatted or sent in clear                  |
| `effect`        | vocabulary | `Step`, one thing to do; `Effect`, what a plugin of the store does beyond its manifest |
| `schema`        | vocabulary | `Document`, a file described once; `Refusal`, with its line; `Property`, what it owes  |
| `record`        | vocabulary | `Store`, declared once; `Shelf`, the rows an adapter keeps; `Book`, a store judged     |
| `channel`       | vocabulary | an outline: the contract of one channel between two computers, compared at the hello   |
| `command`       | machinery  | `Program`: the commands, the help and the error document, derived from the calls       |
| `generator`     | machinery  | `Skill`, `Types`, `Reference`, `JSONSchema`: what is written from the declarations     |

## Owns

- What a call is: its name, its inputs, its example, the ways it fails, whether it destroys, whether it keeps answering.
- What an error is: a code, a type, an exit status, a sentence and a repair.
- What a section of the configuration is: its keys, their kinds and defaults, which are secret, and the one order values are resolved in.
- Everything derived from a declaration: the command, its help, the skill, the generated types, the reference page.
- What a described document is: the types it is described with, its strict reading, a refusal with its place, the properties it supports and the proofs each owes.

## Never

- A product noun (machine, agent, board): it belongs to the brick that owns it.
- A rule about a document: the kernel gives the means to say one, `schema.Rule`, and the rule stays with the unit that owns the document.
- A technology (a file, a process, a socket, the environment): it belongs to an adapter, in a brick's `internal/infrastructure`.
- The list of what a program contains: it belongs to `app/`.

A contract, a domain and an application import the vocabulary only; the machinery is for adapters, proofs and programs.
