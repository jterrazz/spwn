# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

## Contract

- Owns: the one running copy of the composed program, the socket its other faces ask through, and its end when the program is closed.
- Imports: `app/`, the composed program, and the machinery of the kernel.
- Imported by: nothing; the command line and the desktop app reach it through calls, as documents.

It is no brick: what holds the parts of the program is the zone `core/engine`, which this face runs with the spaces `core/core.go` hands it.
