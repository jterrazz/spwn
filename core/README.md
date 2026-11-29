# core

The vocabulary every contract speaks and the machinery that derives a program from it, with no product noun.

| Brick          | Ring       | Gives                                                                              |
| -------------- | ---------- | ---------------------------------------------------------------------------------- |
| `failure`      | vocabulary | `Mode`, one declared way to fail with its repair; `Error`; the exit status         |
| `confirmation` | vocabulary | `Action`, what a call destroys; the word that lets it run                          |
| `call`         | vocabulary | `Declaration`, the one statement of a call; `Bind`; `Ask`, one brick to another    |
| `command`      | machinery  | `Program`: the commands, the help and the error document, derived from the calls   |
| `generator`    | machinery  | `Skill`, the `SKILL.md` of a brick; `Types`, its documents for the other language  |

## Owns

- What a call is: its name, its inputs, its example, the ways it fails, whether it destroys, whether it keeps answering.
- What an error is: a code, a type, an exit status, a sentence and a repair.
- Everything derived from a declaration: the command, its help, the skill, the generated types.

## Never

- A product noun (machine, agent, board): it belongs to the brick that owns it, in `primitives/` or `spaces/`.
- A rule about a document: it belongs to the `internal/domain` of the brick that publishes the document.
- A technology (a file, a process, a socket): it belongs to an adapter, in a brick's `internal/infrastructure`.
- The list of what a program contains: it belongs to `apps/`.

A contract, a domain and an application import the vocabulary only; the machinery is for adapters, proofs and programs.
