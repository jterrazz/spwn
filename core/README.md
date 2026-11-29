# core

What the product is with nothing added: delete every extension, and this still builds, runs and passes its proofs.

| Zone         | Holds                                                                                               | May import                       |
| ------------ | --------------------------------------------------------------------------------------------------- | -------------------------------- |
| `kernel/`    | the vocabulary every contract speaks, and the machinery that derives a program from it              | nothing                          |
| `extension/` | THE API: the one surface an extension imports, and how the core holds what it is handed             | `kernel`                         |
| `plugin/`    | the plugin API: the manifest a plugin of the store is, and what its code is written with            | `kernel`                         |
| `machine/`   | the Machine core: the machine, its settings, its Machinefile, its overview, the engine that is them | `kernel`, `extension`            |
| `agent/`     | the Agent core: an agent, placed on a machine                                                       | `kernel`, `extension`, `machine` |

The API sits below the bricks of the core on purpose: the core gives its own tabs, calls and settings through the same `extension.Extension` value an extension gives, so nothing an extension can do is a privilege of the core's own bricks.

Two things are added to the product, and each has one API here, read as a page of the manual: an extension is a value of `extension/`, and a plugin of the store is a manifest of `plugin/`. Neither imports the other.

To read it: `extension/extension.go` first, then `machine/engine/composition.go`, where the API is honoured; then `plugin/manifest.go`.
