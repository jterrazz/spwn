# core

What the product is with nothing added: delete every extension, and this still builds, runs and passes its proofs.

| Zone         | Holds                                                                                               | May import                           |
| ------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `kernel/`    | the vocabulary every contract speaks, and the machinery that derives a program from it              | nothing                              |
| `extension/` | THE API: the one package an extension imports, and how the core holds what it is handed             | `kernel`                             |
| `machine/`   | the Machine core: the machine, its settings, its Machinefile, its overview, the engine that is them | `kernel`, `extension`                |
| `agent/`     | the Agent core: an agent, placed on a machine                                                       | `kernel`, `extension`, `machine`     |

The API sits below the bricks of the core on purpose: the core gives its own tabs, calls and settings through the same `extension.Extension` value an extension gives, so nothing an extension can do is a privilege of the core's own bricks.

To read it: `extension/extension.go` first, then `machine/engine/composition.go`, where the API is honoured.
