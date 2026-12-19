# core

The core describes machines and runs their operations independently of the extensions the program selects.

| Where to look                        | What you will find                             |
| ------------------------------------ | ---------------------------------------------- |
| [Kernel](kernel/README.md)           | The types and rules contracts share            |
| [Extension API](extension/README.md) | What a feature can contribute and use          |
| [Plugin API](plugin/README.md)       | What a manifest and its effects can describe   |
| [Engine](engine/README.md)           | The services a machine and its extensions need |
| [Machines](machine/README.md)        | What the program knows about a machine         |

## How do the parts fit?

[Composition](core.ts) supplies one set of machine services to the engine.
The engine accepts contributions through their contracts. The
[program](../app/engine/README.md) chooses the extensions to supply.

The zone declarations list permitted imports. Both APIs depend on the kernel.
The engine can use both APIs. The machine zone can also use the engine.
[Architecture](../docs/concepts/architecture.md) follows one request through these boundaries.
