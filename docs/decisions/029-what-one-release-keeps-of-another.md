# ADR-029: What one release keeps of another

**Status:** Superseded by [ADR-030](030-the-memory-is-brought-forward-once-per-release-by-a-ledger-in-the-brick.md)
**Date:** 2026-12-02

## Context

A new release opens the state another one wrote.

## Decision

The memory is what a release brings forward, and the record of its ledger says how.

## Consequences

- This number stays taken, so every other record keeps its own.
