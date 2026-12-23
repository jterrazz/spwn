# ADR-030: The memory is brought forward once per release, by a ledger in the brick

**Status:** Proposed
**Date:** 2026-12-06

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner ruled on 2026-12-06 ("Mémoire et poids : tout ok", `rework/DECISIONS.md`, plan amendment 180) that each release carries the schema migrations from the previous release's memory, while a memory of development is set aside by hand. Until then the memory refused any memory of another stamp (`memory.other-shape`). The memory is one table of JSON documents, `(store, key, document)`, and must hold nothing else; its stamp is a hash of the kept stores' descriptions, carried in `user_version`. The engine is the same binary in the release and the development bundles, and no build sets a constant.

## Decision

An in-house ledger in `core/engine/memory/internal/domain/releases.ts`, judged by Fable (MEM-JUDGE): an ordered list of `{ release, stamp, step? }`, no external library and no bookkeeping table.

- A build is a release when its stamp is the ledger's head; no flag. It opens its own stamp, makes an empty file, and brings a memory of an earlier release of the ledger forward. Every other memory (a later release, a build of development, another program) is refused and kept, with the "Start with a fresh memory" button.
- A migration is a synchronous TypeScript step over the rows. All owed steps and the new stamp run in one immediate transaction that re-reads the shape inside it; a step that throws, or returns anything (an asynchronous step), leaves the memory at its release, `memory.unmigrated`, which offers the same button.
- Before it, a copy is filled on the memory's connection by `ATTACH`, in one step that re-reads the memory's shape, under `memory.db.shape-<stamp>.<UTC>.filling`, made through the place at 0600 where nothing stood, then renamed through the place's descriptor to `memory.db.shape-<stamp>.<UTC>.bak`, never over anything, so a copy cut short is never at the name of a copy. A file already at the copy's name keeps the memory unopened, since no copy was kept. `VACUUM INTO`, the judgment's first form, refuses a pre-made file on macOS's system SQLite 3.51.0 under Bun 1.4.5 ("output file already exists"), so it is not used. Copies are never deleted by the program. A `.filling` file is, at the next opening, once the database's own lock on it is had and it holds only what a copy does (2026-12-23): each was as long as the memory, and they piled up.
- The command line, which never writes, refuses an earlier release as `memory.behind`: open Spwn.
- A release whose memory moved without a step is never built: `make memory-released`, run first by `build-next.sh`, fails unless the build's stamp heads the ledger.
- The first entry is the switch's, with no step; the old Go memory is not read (decision 029). Until the switch ships it is restamped when the shape moves; after it, entries are only appended.
- Two rules of the ledger have no check, and hold by this record and the README alone (the Fable read of 2026-12-06, finding 9):
    - Nothing in the ledger tells a shipped entry from the unshipped head, so "append, never restamp" after the switch rests on the reviewer: a change to the `stamp` of any entry but an unshipped head is refused in review, and `make memory-released`'s message says so.
    - A release whose shape returns to an earlier one carries that one's stamp, which the uniqueness test of the ledger refuses with no way out. Such a release moves the shape again on purpose (a store renamed or a description changed) so its stamp is new; the ledger never holds one stamp twice, since the stamp of a memory must name one release.

## Consequences

- Each release that moves the memory owes one step file and one entry, or its build fails.
- A shipped mistake refuses and keeps the memory, never damages it: only the head migrates.
- Copies accumulate, one per migration; their removal is left to a later decision (HOST-CLEAN).
- Development builds never migrate; their memory moved is set aside by the button.
