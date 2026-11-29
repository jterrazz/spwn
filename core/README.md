# core

The vocabulary every contract speaks and the machinery that derives a program from it, with no product noun.

This is a seed, never a copy of the engine: it holds only what the one working call, `board.post`, uses, written small. Today's vocabulary (`machines/apps/engine/core`, `surface/cli/kit`, `output`, `cmd/generate`) migrates into it brick by brick, and each `brick.yaml` lists under `today:` what it will receive.

| Brick       | Ring       | Gives                                                                              |
| ----------- | ---------- | ---------------------------------------------------------------------------------- |
| `call`      | vocabulary | `Declaration`, the one statement of a call; `Bind`, which makes it a `Handler`     |
| `failure`   | vocabulary | `Mode`, one declared way to fail with its repair; `Error`; the exit status         |
| `command`   | machinery  | `Program`, the commands, the help and the error document derived from the calls    |
| `generator` | machinery  | `Skill`, the `SKILL.md` of a brick built from the same declarations                |

A contract, a domain and an application import the vocabulary only; the machinery is for adapters, proofs and programs.
