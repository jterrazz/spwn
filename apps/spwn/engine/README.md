# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

## Contract

- Owns: the one running copy of the composed program, the socket its other faces ask through, and its end when the program is closed.
- Imports: `apps/spwn`, the composed program, and the machinery of the kernel.
- Imported by: nothing; the command line and the window reach it through calls, as documents.

It is no brick: the Machine core as one thing is `core/machine/engine`, which this face runs.
