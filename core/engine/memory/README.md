# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

## Owns

- The one database file of the engine, `memory.db`, and its one table, `(store, key, document)`. The file lies in the folder the engine holds by a descriptor, `~/.local/state/spwn-next`, beside its socket.
- The shelf of `core/kernel/record` the books of the bricks are opened on. It passes the contract every shelf passes, `core/kernel/record/__tests__/__setup__/gatewaytest.ts`, as the shelf held in the process for the proofs of a brick that keeps a store does, `inProcess`. Each write lands whole or not at all, an amend is one step, and a reader beside a writer sees the memory as it was before the write. A writer killed with no warning leaves every write it finished and none of the step it was inside.
- Its opening, by the engine alone, once it holds its folder and its lock, so one process writes it. The engine's composition hands it the place of the folder: what stands at a bare name, read through the descriptor with no link followed, the file made there at 0600, a file moved or removed, the folder's names written to the disk, the path the folder is held at, and whether that path still leads to it. The database opens the file by that path. Every connection that writes flushes each commit to the disk, with the full flush on macOS. Before the open, the file and the names the database keeps beside it (`-wal`, `-shm`, `-journal`) must each be a regular file of its owner alone with one name. Its one connection is opened before the file is read again through the descriptor, so the file the database opened is the one checked.
- The chain of `migrations`, run at the opening in one step from the shape read inside it, after a copy of the file is made whole beside it, `memory.db.before-<n>`: written under a name of its own in one step, then moved to its name. A copy already there is kept only when nothing of an unfinished write stands beside it and it holds its shape and every row; until a whole copy stands, no step runs. A memory of a newer shape is refused before anything is written to it, judged on a connection that writes nothing and folds nothing in.
- A row whose store or key is no UTF-8, which no build of this program writes, refuses the act that reaches it, naming both in hexadecimal; every other act goes on.
- `memory.dump`: every row, sorted by store then key, each document as it was judged when it was written, and nothing else of the program. With no engine it still answers, `closed: true` in `app/cli/commands.yaml`: the command line holds the engine's folder by a descriptor as the engine does, takes the engine's lock shared, and opens the file read-only after the same checks, so no engine opens it meanwhile. It opens it `immutable` too: read-only alone, the database makes its `-shm` and `-wal` beside the file and leaves them, and immutable it takes no lock of its own and makes nothing, which is safe because the shared lock keeps every writer out. A `-wal` or `-journal` that holds writes, left by an engine ended before folding them in, refuses the read as `memory.closed`, since immutable would miss them and only the engine folds them in. A folder or a file not there reads as an empty memory, and nothing is made; a lock an engine holds, one still starting, refuses the read. The read leaves the folder holding exactly the paths it held.
- `memory.reset`, the command `reset`: it empties every store declared as filled again by the program, in one step, and reaches no kept store and no row of a store the program does not declare.

## Never

- A file outside the engine's folder, or a file of the released program.
- A write by the command line: every call but the dump asks the engine, and says that Spwn is not open when no engine answers.
- A column written by hand: a store is declared once with its description, and its documents are judged by it.
- A secret's value, or anything only the keychain holds.

## The driver

`bun:sqlite`, part of Bun's stable surface, reached through the brick's one driver, `disk`, which a shipped program names at its composition. The brick's own kill, `sqlite.test.ts`, starts a writer of its own (`__tests__/__fixtures__/writer.ts`) and kills it with SIGKILL between two writes and inside a step, then finds every finished write kept and none of the step. The memories the Go wrote, at shapes 0 to 17, a newer one and one left with writes in its log, open, dump and reset as the Go's do, byte for byte (`__tests__/composition.test.ts`, its fixtures made by `__legacy__/go/specs/port/memory`).

The first store is the journal's, `journal.lines`, kept, which a program lists with the primitive and hands to the engine; its step is the second of `migrations`.
