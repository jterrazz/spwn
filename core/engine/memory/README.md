# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

## Owns

- The one database file of the engine, `memory.db`, and its one table, `(store, key, document)`. The file lies in the folder the engine holds by a descriptor, `~/.local/state/spwn-next`, beside its socket.
- The shelf of `core/kernel/record` the books of the bricks are opened on. It passes the contract every shelf passes, `specs/gatewaytest`, as the shelf held in the process for the proofs of a brick that keeps a store does, `record.InProcess`. Each write lands whole or not at all, an amend is one step, and a reader beside a writer sees the memory as it was before the write. A writer killed with no warning leaves every write it finished and none of the step it was inside.
- Its opening, by the one process that holds the engine's folder and its lock exclusive, so one process writes it: the engine, or with no engine the command line for one command it holds them for, `use`. It opens in the folder its holder works in, by its bare name. Before the open, the file and the names the database keeps beside it (`-wal`, `-shm`, `-journal`) are read through the descriptor with no link followed. Each must be a regular file of its owner alone with one name. Every connection is opened before the file is read again through the descriptor, so the file the database opened is the one checked.
- The chain of `migrations`, run at the opening in one step, after a copy of the file is made beside it, `memory.db.before-<n>`. A memory of a newer shape is refused before anything is written to it.
- `memory.dump`: every row, sorted by store then key, each document as it was judged when it was written, and nothing else of the program. With no engine it still answers, `closed: true` in `app/cli/commands.yaml`: the command line holds the engine's folder by a descriptor as the engine does, takes the engine's lock shared, and opens the file read-only after the same checks, so no engine opens it meanwhile. It opens it `immutable` too: read-only alone, the database makes its `-shm` and `-wal` beside the file and leaves them, and immutable it takes no lock of its own and makes nothing, which is safe because the shared lock keeps every writer out. A `-wal` or `-journal` that holds writes, left by an engine ended before folding them in, refuses the read as `memory.closed`, since immutable would miss them and only the engine folds them in. A folder or a file not there reads as an empty memory, and nothing is made; a lock an engine holds, one still starting, refuses the read. The read leaves the folder holding exactly the paths it held.
- `memory.reset`, the command `reset`: it empties every store declared as filled again by the program, in one step, and reaches no kept store and no row of a store the program does not declare.

## Never

- A file outside the engine's folder, or a file of the released program.
- A write by the command line: every call but the dump asks the engine, and says that Spwn is not open when no engine answers.
- A column written by hand: a store is declared once with its description, and its documents are judged by it.
- A secret's value, or anything only the keychain holds.

## The driver

Pure Go, `CGO_ENABLED=0`. Both candidates were built once each on 2026-11-30, with Go 1.27.3 and `-trimpath`, as a probe that opens a file and writes rows, then killed with SIGKILL between two writes and inside a transaction of 5,000 rows, three times per journal mode (rollback and WAL).

| Driver                       | linux-arm64  | darwin-arm64 | Killed on linux-arm64             |
| ---------------------------- | ------------ | ------------ | --------------------------------- |
| `modernc.org/sqlite` v1.63.0 | 9,964,262 B  | 9,958,082 B  | 12 of 12 whole, nothing half-kept |
| `ncruces/go-sqlite3` v0.38.1 | 14,145,615 B | 13,944,482 B | 12 of 12 whole, nothing half-kept |

Both passed the crash test, so the smaller binary is taken: `modernc.org/sqlite`. On darwin-arm64 the brick's own kill, `crash_test.go`, ran on 2026-11-30 in a macOS 26.6.2 VM, the test binary built for it with `GOOS=darwin GOARCH=arm64 CGO_ENABLED=0`: three runs, each killing the writer between two writes and inside the step, and each found every finished write kept and none of the step. The probe of the two drivers was not killed there.

The first store is the journal's, `journal.lines`, kept, which a program lists with the primitive and hands to the engine; its step is the first of `migrations`.
