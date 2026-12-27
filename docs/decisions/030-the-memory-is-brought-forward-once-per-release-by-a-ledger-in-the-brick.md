# ADR-030: The memory is brought forward once per release, by a ledger in the brick

**Status:** Proposed
**Date:** 2026-12-06

Supersedes [ADR-029](029-what-one-release-keeps-of-another.md).

## Context

The memory is one table of JSON documents, `(store, key, document)`, and holds nothing else. Its stamp is a hash of the kept stores' descriptions, carried in `user_version`. A release whose documents change must bring your memory with it, and no build may write into a memory it does not know.

## Decision

A ledger in [`releases.ts`](../../packages/core/engine/memory/internal/domain/releases.ts) lists `{ release, stamp, step? }` in order, with no library and no table of its own.

- A build is a release when its stamp is the ledger's head. It opens its own stamp, makes an empty file, and brings a memory of an earlier release of the ledger forward.
- A memory of any other stamp is refused as `memory.other-shape` before anything is written, kept byte for byte, and offered a fresh start, which sets it aside and never removes it.
- A step is a synchronous function over the rows. All owed steps and the new stamp run in one immediate transaction that reads the shape again inside it. A step that throws leaves the memory at its release, `memory.unmigrated`, with the same fresh start offered.
- Before it, the memory is copied to `memory.db.shape-<stamp>.<UTC>.bak`, made 0600 under a name ending in `.filling`, then renamed, never over anything, so a copy cut short is never at the name of a copy. A file already at that name keeps the memory unopened. A copy is never deleted by Spwn. A `.filling` file is, at the next opening, once it is proved to be one.
- The command line, which never writes, refuses an earlier release as `memory.behind`: open Spwn.
- A release whose memory moved without a step is never built: `make memory-released` fails unless the build's stamp heads the ledger.
- Entries are only appended. Nothing in the ledger tells a shipped entry from an unshipped head, so a change to a shipped `stamp` is refused in review. The ledger never holds one stamp twice: a release that returns to an earlier shape renames a store or a description, so its stamp is new.

The same line holds for every document: a key it does not have is refused as unknown, by its name and the nearest one.

## Consequences

- Each release that moves the memory owes one step file and one entry.
- A mistake refuses and keeps the memory, never damages it.
- Copies accumulate, one per move.
- A development build moves no memory: one whose shape moved is set aside by the fresh start.
