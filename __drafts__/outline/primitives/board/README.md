# board

Channels of messages kept in a project folder, posted and read by people and agents alike.

It is the example of a primitive that stands alone, with a real adapter over the folder of a project it is handed and a fake: two calls, `board.post` and `board.read`.

```sh
make skeleton-build
.artifacts/go/spwn board post general "the build is green"
.artifacts/go/spwn board read general --json
```

## Read it in five minutes

1. `contract/post.go`, `read.go`, `errors.go`: the two calls, their documents, each way they fail and its repair.
2. `internal/domain/board.go`: the rules, with nothing running: a channel's name, a message's text, its number.
3. `internal/application/board.go`, then `internal/application/gateway/messages.go`: one use case per call, and the one thing it needs from outside.
4. `internal/infrastructure/files/` and `__legacy__/go/primitives/board/specs/fake/`: the adapter, and the fake of proofs; `__legacy__/go/primitives/board/specs/gatewaytest/` is the one suite both pass.
5. `contract/folder.go`: what the adapter needs of the folder of a project, which the program opens through its one door to the files of the computer, `core/engine/system`, and hands the brick.
6. `composition.go`: where the adapter meets the contract, and all a program knows of the brick.
7. `__legacy__/go/primitives/board/specs/board_test.go`: every declared outcome, once, through the derived command, the streams exact.

`skill/SKILL.md` is generated from the declarations by `make skeleton-generate`.

## Owns

- The channel and the message: the name a channel may have, what a text is, how messages are numbered.
- The calls `board.post` and `board.read`, and every error code that starts with `board.`.
- The files `board/<channel>.jsonl` of a project folder: nothing else reads or writes them.

## Never

- Who may post, or which agent is speaking: it goes to the brick of `core/agent/` that owns agents, which hands a text to `board.post`.
- A flow that reacts to a message: it goes to `primitives/flow`, joined to the board by a brick of a space.
- A command or a flag written by hand: `core/kernel/command` derives them from the contract.
- A generic component (a list, a bubble): it goes to `ui/components`.

## What is a seed here

- A message is a text and its place in the channel: no author, no date, no thread.
- A read that follows reads its channel's file again every quarter of a second: a project's folder tells no one it changed.
- A post replaces its channel's file whole, held to what it read: of two posts at the same instant one lands, and the other is refused as changed and is posted again. A channel holds at most 32 MiB.
- The text a terminal prints is a generic rendering of the answer, until a page vocabulary exists.
- No screen of the program draws a channel yet: its display comes with the screen that asks for it.
