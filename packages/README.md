# packages

What the programs are built from, each folder with one owner.

| Folder                                 | What it holds                                                   |
| -------------------------------------- | --------------------------------------------------------------- |
| [Core](core/README.md)                 | The kernel, the APIs, the engine and the machines               |
| [Extensions](extensions/README.md)     | The features beyond the core, grouped by domain                 |
| [Primitives](primitives/README.md)     | The parts that stand alone and that a program lists             |
| [UI](ui/README.md)                     | What every surface is drawn with                                |
| [Native door](native/door/README.md)   | The system calls the engine loads, and the supervisor beside it |
| [Test](test/double/README.md)          | The machines and the runner every proof composes                |
| [Types of ssh2](ssh2-types/index.d.ts) | The declarations of the one transport library                   |

[The product](../product.yaml) lists which of them are zones. The programs
are in [apps](../apps/README.md), and the content that ships as data is in
[the store](../store/README.md).
