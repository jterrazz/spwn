# board

Channels of messages kept in a project folder, posted and read by people and agents alike.

It is the first brick that works, and it is here to show the minimal form of one: two calls, `board.post` and `board.read`, each declared once and run end to end.

```sh
make skeleton-build
.artifacts/go/spwn-next board post general "the build is green"
.artifacts/go/spwn-next board read general --json
```

## The form

| Folder                           | Layer          | Holds                                                                                  |
| -------------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| `contract/`                      | contract       | the only door: the calls declared, their documents, the ways they fail and the repair  |
| `internal/domain/`               | domain         | the rules, pure: a channel's name, a message's text, its number                        |
| `internal/application/`          | application    | one use case per call; it alone speaks to a port                                       |
| `internal/application/ports/`    | application    | what the brick needs from outside, and the one suite every adapter passes              |
| `internal/infrastructure/files/` | infrastructure | the adapter that keeps a channel as `board/<channel>.jsonl` in the project folder      |
| `internal/infrastructure/fake/`  | infrastructure | the adapter of proofs, licensed by the same suite                                      |
| `composition.go`                 | composition    | `Compose`, the one place adapters meet ports, and all a program knows of the brick     |
| `specs/`                         | proofs         | every declared outcome of every call, once, through the derived command, streams exact |
| `skill/SKILL.md`                 | derived        | what an agent reads, generated from the declarations by `make skeleton-generate`       |

Imports go leftward only, `contract <- domain <- application <- infrastructure <- composition`, and [the skeleton's laws](../../specs/architecture/skeleton/README.md) refuse the rest.

## What is a seed here

- A message is a text and its place in the channel: no author, no date, no thread.
- Two posts at the same instant both land, since a post only appends; nothing orders them beyond the file.
- The text a terminal prints is a generic rendering of the answer, until a page vocabulary exists.
- The proofs are Go tests that drive the derived command in process. They become documents of the `cli` kind in `specs/cli/` once that kind can run inside a brick: today the toolchain refuses a `specs/cli/` folder that has no runner of its own.
