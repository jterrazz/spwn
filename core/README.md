# core

What the product is with nothing added: delete every extension, and this still builds, runs and passes its proofs.

| Zone         | Holds                                                                                        | May import                         |
| ------------ | -------------------------------------------------------------------------------------------- | ---------------------------------- |
| `kernel/`    | the vocabulary every contract speaks, and the machinery that derives a program from it       | nothing                            |
| `extension/` | THE API: the one surface an extension imports; a surface, and no holder                      | `kernel`                           |
| `plugin/`    | the plugin API: the manifest a plugin of the store is, and what its code is written with     | `kernel`                           |
| `engine/`    | the engine: what runs under the three spaces, holds the parts, and names no brick of a space | `kernel`, `extension`              |
| `machine/`   | the Machine space: the machine, its settings, its Machinefile, its overview                  | `kernel`, `extension`, `engine`    |
| `agent/`     | the Agent space: an agent, placed on a machine                                               | the same, and `machine`            |
| `os/`        | the OS space: what composes primitives, machines and agents; its first brick is the project  | the two other spaces, `primitives` |

The core is the kernel, the two API surfaces (`extension`, `plugin`), the engine, and the three spaces of the product: Machine, Agent and OS.

The engine is under the spaces and names none of their bricks. One file does, `core.go` here: it hands the bricks of the spaces to the engine, and it is what a program composes. A rule refuses any other file that reaches into a space from outside the spaces.

The spaces lean one way: Agent may lean on Machine, OS on both, never the reverse, and the kernel and the two APIs import no space. Each says which space it is by `space:` in its `zone.yaml`, an extension says which one it adds a capability to by `Space` in its value, and two rules of the borders (`__legacy__/go/specs/architecture/skeleton/borders.md` at the tag `legacy-go`, deleted with the Go oracle) held both.

The API sits below the bricks of the core on purpose: the core gives its own pages, calls and settings through the same `extension.Extension` value an extension gives, so nothing an extension can do is a privilege of the core's own bricks.

Two things are added to the product, and each has one API here, read as a page of the manual: an extension is a value of `extension/`, and a plugin of the store is a manifest of `plugin/`. Neither imports the other.

To read it: `extension/extension.go` first, then `engine/engine/composition.go`, where the API is honoured, and `core.go`, where the spaces are handed to it; then `plugin/manifest.go`.
