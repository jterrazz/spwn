# app

The one program: the core, the primitives it lists and its list of extensions, behind three faces.

Spwn is one program, as a desktop application is: one version, one list of extensions, no process left behind when it is closed. So the repository holds one `app/`, and what looks like several programs is its faces, each a folder here.

```sh
make build                                             # each program for macOS on arm64
.artifacts/bun/darwin-arm64/spwn                         # every command, derived from the calls
.artifacts/bun/darwin-arm64/spwn extensions list          # what this build holds, living and outlined
.artifacts/bun/darwin-arm64/spwn configuration show       # how it runs, and the variable that sets each key
.artifacts/bun/darwin-arm64/spwn machines show dev --json # a machine and its pages, each an open string
```

| Face       | Status  | Is                                                                           |
| ---------- | ------- | ---------------------------------------------------------------------------- |
| `cli/`     | living  | the command line: it composes, and refuses to start on a wrong configuration |
| `engine/`  | outline | the process that holds the composed core while the program is open           |
| `desktop/` | living  | the one desktop app: the window, the Guide of the first launch, the menu bar |

The window, the Guide and the menu bar are parts of the desktop, and no longer faces: one process, one folder, one entry per system.

## Read it in two minutes

1. `program.yaml`: the declaration: the name the program answers to, its faces, the bricks it composes.
2. `extensions.go`: the list. An extension is in the program when its line is here.
3. `program.go`: the composition: the core handed the list, the primitives, the Agent core.
4. `cli/main.go`: the binary: it composes, and refuses to start on a wrong configuration.
5. `desktop/src/infrastructure/inbound/window/window.ts`: the window: it asks a machine for its pages and draws each with the display the generated list gives.
6. `specs/`: the proofs of the assembly, the only ones no brick can hold.

## Its `specs/`

These are the proofs of the assembly, the only ones no brick can hold: deleting an extension breaks nothing else, one journey crosses the faces, and what crosses the wire is the same with and without extensions.

A brick proves itself in its own `specs/`. What is proved here exists only once everything is put together, so it lives with the program that puts it together.

| File               | Proves                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `deletion_test.go` | with the folder of an extension and its line gone, the program builds and nothing written by hand changed                                |
| `home_test.go`     | the built program is run by `told`, or by `following` while it keeps answering, in a home made for the run that leads nowhere outside it |
| `story_test.go`    | one journey through the built binary, from a machine started to the same machine deleted                                                 |
| `wire_test.go`     | the documents of the core are the same bytes with no extension and with all of them                                                      |

Each is listed, with the test that proves it bites, in the borders, `__legacy__/go/specs/architecture/skeleton/borders.md` at the tag `legacy-go`, deleted with the Go oracle.

## Owns

- The list of extensions, in the one file of the repository that names any, `extensions.go`.
- Its faces, each a folder with its `face.yaml`.
- The proofs of the assembly, in `specs/`.

## Never

- The name of an extension outside `extensions.go` and its own proofs.
- A value read from the environment: a face is given the configuration by the engine, through `configuration.show`.
- A rule, a document or a call: they belong to the unit that owns the noun.
- A command written by hand: every command is derived from a call.
- A display named by hand: the window draws what the generated list gives it, by the name a page carries.
- A second program: a face is a folder here, and what is shipped beside the program is a script of the root.
