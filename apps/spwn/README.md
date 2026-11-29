# spwn

The one program, as the core, its primitives and the list of its extensions, and the specimen binary that runs them.

```sh
make skeleton-build
.artifacts/go/spwn-next                         # every command, derived from the calls
.artifacts/go/spwn-next engine extensions       # what this build holds
.artifacts/go/spwn-next engine configuration    # how it runs, and the variable that sets each key
.artifacts/go/spwn-next machine read dev --json # a machine and its tabs, each an open string
```

## Read it in two minutes

1. `extensions.go`: the list. An extension is in the program when its line is here.
2. `program.go`: the composition: the core handed the list, the primitives, the Agent core.
3. `spwn-next/main.go`: the binary: it composes, and refuses to start on a wrong configuration.
4. `window/src/window.ts`: the window: it asks a machine for its tabs and draws each with the display the generated list gives.
5. `specs/`: one story through the built binary; the deletion test of every extension; the wire, the same with and without them.

## Owns

- The list of extensions, and the one file that names them.
- The window, and `window/src/displays.generated.ts`, written from the list.

## Never

- The name of an extension outside `extensions.go` and its own proofs.
- A value read from the environment: the window is given the configuration by the engine, through `engine.configuration`.
- A rule: it goes to the unit that owns the noun.
