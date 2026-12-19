# ADR-006: A move of the owner's files is planned whole, asks first, and refuses onto data

**Status:** Proposed
**Date:** 2026-11-30

## Context

Setting up a machine can move what an app already left at the root of a home, so that the app keeps its files where its settings now point. The previous program (records ADR-057 and ADR-075 of the code now replaced) moved part of a home and left the rest behind, moved hundreds of megabytes and tens of gigabytes of virtual machine disks without a word, and refused a harmless merge of two copies of one cache, which made the offered repair dead.

## Decision

A move is planned whole before anything moves, and it is said before it is made: one row per move, from where, to where, and its size, or the file it deletes.

- On a terminal the program asks, and a no ends the run before any step, since a setting written without its files moved would point an app at an empty folder. Off a terminal the run is refused before any step, and the confirmation of the call answers it.
- With nothing to move it says nothing more and asks nothing.
- An entry that a cache destination already holds is dropped from the old place, and the copy of the destination is kept: both are the same rebuildable cache, and a refusal there protects nothing.
- Any other destination that holds something refuses the whole move, naming the path and the repair. What is there may be the only copy the owner has.
- A move also writes the setting of its app, so that the app looks at the new place and the folder does not come back.

## Consequences

- The ask is the confirmation of the kernel, `core/kernel/confirmation`, at the level of a loss, and the plan is what the call answers when it is asked to change nothing.
- A script that runs the first run on a machine with files at the root of a home passes the confirmation by its flag.
- The old copy of a cache entry is lost on a move, and that is accepted because a cache is rebuildable by definition.
