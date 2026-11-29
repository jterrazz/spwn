# board

Channels of messages kept in a project folder, posted and read by people and agents alike.

It is the example of a primitive that stands alone, with a real adapter over files and a fake, and of a display hosted twice: two calls, `board.post` and `board.read`, and one component drawn from what the second answers.

```sh
make skeleton-build
.artifacts/go/spwn-next board post general "the build is green"
.artifacts/go/spwn-next board read general --json
```

## Read it in five minutes

1. `contract/post.go`, `read.go`, `errors.go`: the two calls, their documents, each way they fail and its repair.
2. `internal/domain/board.go`: the rules, with nothing running: a channel's name, a message's text, its number.
3. `internal/application/board.go`, then `ports/messages.go`: one use case per call, and the one thing it needs from outside.
4. `internal/infrastructure/files/` and `fake/`: the two adapters; `ports/portstest/` is the one suite both pass.
5. `composition.go`: where the adapter meets the port, and all a program knows of the brick.
6. `specs/board_test.go`: every declared outcome, once, through the derived command, the streams exact.

7. `display/thread.ts`: the channel drawn from the document `board.read` answers. It asks for nothing; `display/contract.ts` is its types, generated from the Go contract.
8. `web/src/index.ts`: the thin page of the brick, which asks the program and hands the document to the display. `apps/spwn/screens/board.ts` hosts the same display in the program.

`skill/SKILL.md` and `display/contract.ts` are generated from the declarations by `make skeleton-generate`.

## Owns

- The channel and the message: the name a channel may have, what a text is, how messages are numbered.
- The calls `board.post` and `board.read`, and every error code that starts with `board.`.
- The files `board/<channel>.jsonl` of a project folder: nothing else reads or writes them.

## Never

- Who may post, or which agent is speaking: it goes to the brick of `core/agent/` that owns agents, which hands a text to `board.post`.
- A flow that reacts to a message: it goes to `primitives/flow`, joined to the board by a brick of a space.
- A command or a flag written by hand: `core/kernel/command` derives them from the contract.
- A request in `display/`: a host asks (`web/`, a screen of `apps/spwn`), and the display draws what it is given.
- A generic component (a list, a bubble): it goes to `ui/components`.

## What is a seed here

- A message is a text and its place in the channel: no author, no date, no thread.
- Two posts at the same instant both land, since a post only appends; nothing orders them beyond the file.
- The text a terminal prints is a generic rendering of the answer, until a page vocabulary exists.
- The display answers markup as a string, with no component of `ui/` yet; the page asks by running the program, since nothing serves the calls over a socket yet.
