# ports

See what listens on a machine, and share a port beyond it.

## Contract

- Owns: the ports a machine listens on, the ones it declares, and the rule of how far each may be shared.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `apps/spwn/extensions.go` lists it.

What it will give is `extension.go`, by name. Its name is also the name of a layer of the anatomy, which the rule that reads names cannot tell apart.
