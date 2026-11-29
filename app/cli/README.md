# cli

The command line of the program: one binary, every command derived from a call.

## Owns

- `main.go`: it composes the program, hands its calls to the machinery of commands, and exits with the status of the call.
- The refusal to start: a program that cannot be composed, or whose configuration is wrong, says why and runs nothing.

## Never

- A command written by hand: its name, its help and its errors come from the declaration of a call.
- A rule or a document: they belong to the unit that owns the noun.
