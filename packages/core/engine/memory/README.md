# memory

What the engine remembers, in one embedded database file: each row a document read by its one description.

## Owns

- [Composition](composition.ts) supplies the shelf the program's stores share.
- The [SQLite adapter](internal/infrastructure/sqlite/) opens the database and
  checks rows, structure and the recorded version.
- [Release steps](internal/domain/releases.ts) describe the path between versions.

## Never

- Invents a document's meaning. The owner declares a [store](../../kernel/record/README.md)
  and what may be refilled.
- Advances an older database without first making a copy.

## What survives a crash?

The engine holds the channel's state folder and exclusive lock before it
opens `memory.db` beside the socket. The file and any `-wal`, `-shm` or
`-journal` companions must be regular files owned by this user with one
name and no group or other access. New databases use `0600`.
[Checks](internal/infrastructure/sqlite/checks.ts) use the directory
descriptor without following links. SQLite opens by path. The path must
still name the held directory and the file identity is checked again
after opening.

The [driver](internal/infrastructure/sqlite/driver.ts) uses `bun:sqlite`,
full synchronous writes and requests full flushes on macOS. One table holds
store, key and document. A read and write through `amend` are atomic together. A concurrent reader sees
the prior committed state. [Interruption tests](internal/infrastructure/sqlite/__tests__/sqlite.test.ts)
kill a writer between and during writes. On reopening, completed writes
survive and the interrupted transaction leaves no partial change.

### Why has the close no limit?

Each change is on the disk, in the write-ahead log, before its call is
answered. Closing copies that log into `memory.db`, flushes both and removes
the log. The [close](internal/infrastructure/sqlite/sqlite.ts) is one call of
SQLite that holds the process until it ends, so no timer can stop it. The time
is the disk's: the copy is small, since SQLite folds the log in by itself
about every 1,000 pages.

Leaving the log behind would be faster and lose nothing, since the next
opening reads it. The [offline reader](#can-i-inspect-rows-with-the-engine-closed)
refuses a memory with a log in it, so `spwn memory dump` would answer
`memory.closed` after such a stop. A close cut by a kill has that same effect.

## What must a change to stored data prove?

[Kept stores](internal/domain/shape.ts), including `journal.lines`
and `journal.machines`, must match their declared descriptions or composition can fail with
`memory.unshaped`. Their sorted names and fingerprints determine the
`user_version` stamp. The [composition test](__tests__/composition.test.ts)
pins it. Refillable stores are outside that table.

Only a build matching the last stamp in the release ledger migrates earlier
listed versions. An empty unstamped file can be initialised. A development
build with a different stamp cannot migrate an old database. The steps
through ledger entry 0.22 leave earlier rows unchanged. Old plugin rows
have no package receipts and cannot authorize removal. Older journal
entries can omit the target and failure sentence. A call can also be answered
without its journal line, which the engine's log then says. Earlier migrations also
leave missing guest identities and completion times unset. Inspect [older guests](../rules/README.md#why-was-a-guest-left-alone)
without that evidence manually.

### What does a person do with a damaged memory?

A file cut short, or one that is no database, stops the engine with `memory.unopened`. Its repair
names the file and the folder it stands in, and says to move it, with its `-wal` and `-shm`, to a folder of
one's own. A file its owner cannot read gets the `chmod` that gives it back.
Spwn deletes nothing. The [doctor's proofs](../../../../apps/engine/specs/whole/life/doctor.test.ts) hold
each case.

### What happens if migration stops?

Inspect the [forward path](internal/infrastructure/sqlite/forward.ts).
It takes a copy beside the database before applying release steps.
A completed copy is `memory.db.shape-<stamp>.<UTC>.bak`. An interruption
can leave a `.filling` file instead. The next opening
[takes it away](internal/infrastructure/sqlite/swept.ts) when it holds only what a copy does
and no process fills it. At any doubt it stays, and the memory opens all the same.
A new copy starts at `0600`, under the first second from now that no
earlier copy or `.filling` file holds. If the next ten seconds are all
taken, opening stops with `memory.unopened`. A
completed copy is renamed without replacing a backup. Migration and
reset do not purge completed copies. Protect them as you
would the database. Removing the state folder can remove all of them.

The steps and new stamp share one transaction. Each step must finish
synchronously and return `undefined`. A throw or other return causes
`memory.unmigrated` and leaves the prior version and its completed copy.

[Opening](internal/infrastructure/sqlite/stamp.ts) refuses an unfamiliar
shape with `memory.other-shape` before opening it for writing. Open the later release that wrote it. With none,
move the files aside as the repair says: nothing is deleted, and Spwn starts
with nothing remembered. Changing the stamp alone
does not migrate the rows.

Use [fresh databases](specs/memory/fresh/), [books](specs/memory/books/) and
[stamps](specs/memory/stamps/) to exercise the change.
The [app build](../../../../apps/desktop/specs/bench/build-app.sh) runs
`make memory-released` to compare the stamp with the head of the ledger.
Append a release and step for a changed kept shape.

## Can I inspect rows with the engine closed?

`spwn memory dump` answers either way. With the engine closed, the
[offline reader](../../../../apps/engine/recall.ts) reads the same rows in the
same order. It requires a shared engine lock, so an engine that is opening
or closing refuses it. Missing state, lock or database reads as empty. It
creates none of them.

[SQLite reads](internal/infrastructure/sqlite/read.ts) use the same file
checks, read-only and immutable under that lock. No companion files are
created. A database awaiting migration can return `memory.behind`.
A nonempty write-ahead log or rollback journal can return `memory.closed`.
Only the engine can recover those writes or migrate the file.

With the engine open, the dump gives documents in store and key order.
An unknown store filter fails. An invalid UTF-8 store or key can fail
the operation that reaches it and expose both names in hexadecimal.
Other operations can continue. Vault secret values belong only in the
keychain. Keep them out of records. A dump can still expose private
documents and is unsuitable for sharing unreviewed.

## What does reset erase?

- A [dump](contract/memory.ts) reads rows for inspection. It can contain private
  records. It leaves them in place.
- A normal `spwn reset` asks for `--confirm reset` and empties refillable
  stores in one transaction. Undeclared stores and kept records such as
  the journal and rule switches remain. So does the **last word** on
  something that still stands: any [extension history](../engine/internal/infrastructure/books/histories.ts)
  that keeps one document. That covers the file a machine follows, what was
  applied to it and a held lid.
- **`--fresh` also clears kept and unrecognized stores**, including machine
  records, grants and pairings. [Fresh reset](internal/application/memory.ts)
  asks the configured vault to forget the channel's keychain items first.
  A refusal there stops the database reset. An interruption between the two
  can leave records for values already removed. Preferences and machine
  disks stay in place.

## When one record cannot be read

`spwn doctor` names each one, says what still works and what to do. It changes
nothing. A last word, a plugin's install, a followed source and the vault's book
can each be [set aside alone](internal/application/aside.ts). The row leaves its
store and keeps its bytes under `memory.aside`, which no part of Spwn reads.
`spwn memory dump --store memory.aside` prints it. A fresh start erases it.

## Before a fresh start

A fresh start empties those last words too. An extension can say what its
record still has to take back, such as a [served share](../../../extensions/machines/ports/README.md#what-if-a-change-fails)
or a [lid kept awake](../../../extensions/machines/awake/README.md#what-happens-to-the-lid).
While one does, the start is refused with `memory.unsettled` before the
keychain is asked anything. A record that cannot be read counts as one.

- `spwn reset --fresh --plan` names every store it would empty and what each
  keeps, or what must be taken back first. It asks no word.
- Take back what the refusal names, then start fresh again.
- For a record that cannot be read, `spwn reset --record <store>/<key>` sets
  that one alone aside, once you confirm. Spwn then no longer knows what it set
  outside for it, such as a share in Tailscale or a lid kept awake. Take that
  back by hand. A record that can be read is refused with `memory.readable`.
- `memory.two-resets` means `--fresh` and `--record` were asked together.
- `memory.half-fresh` means the keychain items are gone and the rows are
  not. The same command finishes the work.
- Record the [files each machine follows](../../machine/machinefile/README.md#when-is-a-file-followed).
  Nothing outside the memory depends on them, so a fresh start forgets them.
