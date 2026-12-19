# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Owns

- Reading and listing the owner's files, the built-in store and shared sources.
- [Creating and copying](internal/application/writing.ts) files into the owner's source.
- [Adding, updating and removing](internal/application/sources.ts) shared sources.

## Never

- Tries another source when the name specifies one.
- Overwrites an existing entry to create a new one.
- Installs a plugin or runs a Machinefile.

## Where did an entry come from?

Use `spwn library show @spwn/agent-ready` to inspect a built-in pack.
A qualified name identifies the source. [Reading](internal/application/reading.ts)
includes the file and any files beside it in its own folder.

| Change                        | Read                                       | Proof                                   |
| ----------------------------- | ------------------------------------------ | --------------------------------------- |
| A source layout or name       | [Layout](internal/application/layout.ts)   | [Rules](specs/library/rules/)           |
| A copied entry and its files  | [Reading](internal/application/reading.ts) | [Entries](specs/library/entry/)         |
| The revision a source follows | [Clones](internal/application/clones.ts)   | [Source records](specs/library/record/) |

The shared-source record advances only after the new copy is ready.
Changing that record is separate from applying a machine's file.
