# ADR-010: A primitive keeps only the record of its own noun

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The journal is a primitive: it stands alone and imports `core/kernel` only. It must also be kept: a reset of the memory never reaches what happened. The rule D-08 said a primitive keeps no record, since a record was the engine's or a space's. So the journal could either leave the primitives for the engine, where every space would reach it through the engine, or the rule could change.

## Decision

A primitive may keep a record whose noun is its own name, `journal.lines` for `primitives/journal`, and no other. It declares the store in its contract, and the program lists it with the engine and hands the primitive the shelf of the memory; the primitive opens no shelf of its own and imports nothing of the engine. D-08 refuses a record a primitive declares under another noun, and its fixture proves it bites.

## Consequences

- A primitive stays standalone: its proofs run on `record.InProcess`, the shelf of the kernel held in the process, and never on the engine's database.
- A record still has one owner: a primitive's noun is its own name, so no two bricks declare the same noun.
- A primitive that keeps a record owes what every kept store owes: a migration step that names its shape, and proofs of its own that judge its document, since S-13 holds only the documents a person writes.
