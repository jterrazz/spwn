# spwn

The one program: the core, the primitives it lists and its list of extensions, behind four faces.

```sh
make skeleton-build
.artifacts/go/spwn                         # every command, derived from the calls
.artifacts/go/spwn engine extensions       # what this build holds, living and outlined
.artifacts/go/spwn engine configuration    # how it runs, and the variable that sets each key
.artifacts/go/spwn machine read dev --json # a machine and its tabs, each an open string
```

| Face       | Status  | Is                                                                           |
| ---------- | ------- | ---------------------------------------------------------------------------- |
| `cli/`     | living  | the command line: it composes, and refuses to start on a wrong configuration |
| `engine/`  | outline | the process that holds the composed core while the program is open           |
| `window/`  | living  | the window: it asks a machine for its tabs and draws each with its display   |
| `menubar/` | outline | the menu bar, inside the application                                         |

## Read it in two minutes

1. `extensions.go`: the list. An extension is in the program when its line is here.
2. `program.go`: the composition: the core handed the list, the primitives, the Agent core.
3. `cli/main.go`: the binary: it composes, and refuses to start on a wrong configuration.
4. `window/src/window.ts`: the window: it asks a machine for its tabs and draws each with the display the generated list gives.
5. `specs/`: one story through the built binary; the deletion test of every living extension; the wire, the same with and without them.

## Owns

- The list of extensions, and the one file that names them.
- Its faces, each a folder with its `host.yaml`.

## Never

- The name of an extension outside `extensions.go` and its own proofs.
- A value read from the environment: a face is given the configuration by the engine, through `engine.configuration`.
- A rule: it goes to the unit that owns the noun.
