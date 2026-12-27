# ADR-024: An update is asked of each key, and never writes the file

**Status:** Proposed
**Date:** 2026-11-30

## Context

`spwn machinefile update` moves what a file lists as far as its version ranges allow, and prints what moved. The Machinefile is your file, so no command writes it, and a lock written beside it would be a second file to keep. The core knows no key by name: what "as far as the range allows" means is the word of the part that gives the key.

## Decision

- A key may answer an update: the steps that move the items its document lists as far as the document allows. A key without one has nothing that moves.
- `machinefile update` is a call of `packages/core/machine/machinefile`. It asks each key that answers, in the plan's order, and runs the steps as an apply runs a plan: shown with a digest, run only when given it back, a failure stopping its key and what waits on it, admin steps through the one port of root.
- An update writes neither your file nor the record of what was applied: what it moved is said in its answer.

## Consequences

- Your comments, order and spacing hold whatever an update does.
- What moved is not kept: a later apply reads the file as it is.
