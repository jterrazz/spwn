# packages/core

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
[program](../../apps/engine/README.md) chooses the extensions to supply.

The kernel imports no product zone. Each API can import the kernel and
neither can import the other. The engine can use both APIs but cannot
import machine bricks. The [machine zone](machine/zone.yaml) can use all
four. It is the only running space. [Agent and OS](../../product.yaml)
remain drafts. Keep the kernel and APIs free of space dependencies.
Core bricks can give pages, calls and settings through the extension
contract. An extension gets only the capabilities it has been granted.
[Architecture](../../docs/concepts/architecture.md) follows one request through these boundaries.
