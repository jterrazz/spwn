# devices

Say which devices may reach a machine, and forget one.

## Contract

- Owns: the devices a machine lets in, the key each one holds, and the forgetting of one.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `apps/spwn/extensions.go` lists it.

What it will give is `extension.go`, by name.
