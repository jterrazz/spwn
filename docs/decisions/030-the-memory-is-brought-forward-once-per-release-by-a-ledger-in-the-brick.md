# ADR-030: The memory is brought forward once per release, by a ledger in the brick

**Status:** Proposed
**Date:** 2026-12-06

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner ruled on 2026-12-06 ("Mémoire et poids : tout ok", `rework/DECISIONS.md`, plan amendment 180) that each release carries the schema migrations from the previous release's memory, while a memory of development is set aside by hand. Until then the memory refused any memory of another stamp (`memory.other-shape`). The memory is one table of JSON documents, `(store, key, document)`, and must hold nothing else; its stamp is a hash of the kept stores' descriptions, carried in `user_version`. The engine is the same binary in the release and the development bundles, and no build sets a constant.

## Decision

An in-house ledger in `core/engine/memory/internal/domain/releases.ts`, judged by Fable (MEM-JUDGE): an ordered list of `{ release, stamp, step? }`, no external library and no bookkeeping table.

- A build is a release when its stamp is the ledger's head; no flag. It opens its own stamp, makes an empty file, and brings a memory of an earlier release of the ledger forward. Every other memory (a later release, a build of development, another program) is refused and kept, with the "Start with a fresh memory" button.
- A migration is a TypeScript step over the rows. All owed steps and the new stamp run in one immediate transaction that re-reads the shape inside it; a step that throws leaves the memory at its release, `memory.unmigrated`, which offers the same button.
- Before it, a copy `memory.db.shape-<stamp>.<UTC>.bak` is made through the place at 0600 where nothing stood and filled on the memory's connection by `ATTACH`. `VACUUM INTO`, the judgment's first form, refuses a pre-made file on macOS's system SQLite 3.51.0 under Bun 1.4.5 ("output file already exists"), so it is not used. Copies are never deleted by the program.
- The command line, which never writes, refuses an earlier release as `memory.behind`: open Spwn.
- A release whose memory moved without a step is never built: `make memory-released`, run first by `build-next.sh`, fails unless the build's stamp heads the ledger.
- The first entry is the switch's, with no step; the old Go memory is not read (decision 029). Until the switch ships it is restamped when the shape moves; after it, entries are only appended.

## Consequences

- Each release that moves the memory owes one step file and one entry, or its build fails.
- A shipped mistake refuses and keeps the memory, never damages it: only the head migrates.
- Copies accumulate, one per migration; their removal is left to a later decision (HOST-CLEAN).
- Development builds never migrate; their memory moved is set aside by the button.
