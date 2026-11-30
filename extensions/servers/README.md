# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

## Contract

- Owns: which machines are servers, and what being one adds: kept across restarts, reached from outside, brought back when it stops.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `app/extensions.go` lists it.

It is the first extension that is on for some machines and off for the others. A machine is made permanent or thrown away by the core, and says nothing of a server: what a server is lives here, and is turned on per machine.

Its commands are its calls, under its own noun, in the group of the space it says: `spwn servers list`, `spwn servers enable`, `spwn servers disable`. Nothing else is written for them.

What it will give is `extension.go`, by name.
