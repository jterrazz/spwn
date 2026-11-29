# awake

Keep a machine from sleeping while work runs on it, and say when it is kept.

## Contract

- Owns: whether a machine is kept from sleeping, until when, and for whom.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `apps/spwn/extensions.go` lists it.

What it will give is `extension.go`, by name.
