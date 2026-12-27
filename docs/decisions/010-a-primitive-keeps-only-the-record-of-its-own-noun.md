# ADR-010: A primitive keeps only the record of its own noun

**Status:** Proposed
**Date:** 2026-11-30

## Context

The journal is a primitive: it stands alone and imports `packages/core/kernel` only. It must also be kept, since a reset of the memory never reaches what happened. Moved into the engine, every space would have to reach it through the engine.

## Decision

A primitive may keep a record whose noun is its own name, `journal.lines` for `packages/primitives/journal`, and no other. It declares the store in its contract, and the program lists it with the engine and hands the primitive the shelf of the memory. The primitive opens no shelf of its own and imports nothing of the engine. Rule D-08 refuses a record a primitive declares under another noun.

## Consequences

- A primitive stays standalone: its proofs run on a shelf held in the process, never on the engine's database.
- A record still has one owner: a primitive's noun is its own name, so no two bricks declare the same noun.
- A primitive that keeps a record owes what every kept store owes: a migration step that names its shape, and proofs that judge its document.
