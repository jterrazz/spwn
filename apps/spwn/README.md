# spwn

The one program, as the list of bricks it links and the specimen binary that runs them.

```sh
make skeleton-build
.artifacts/go/spwn-next
```

## Read it in five minutes

1. `composition/composition.go`: the list. A brick absent from it is not linked; a filler absent from it fills nothing.
2. `spwn-next/main.go`: the binary, which hands the list to `core/command` and exits with what it answers.
3. `specs/story_test.go`: the story that crosses the bricks, through the built binary.
4. `screens/board.ts`: a screen, which hosts the display of a brick and draws nothing of its own.

## Owns

- The list of bricks the program links, in the order of the zones.
- The choice of what fills each slot by code: one line per filler.
- The name of the binary.

## Never

- A command, its help or an error: they are derived from the calls of the listed bricks.
- A rule or a document: they belong to the brick that owns the noun.
- An adapter: a brick's `composition.go` chooses its own; the program only lists the brick.
