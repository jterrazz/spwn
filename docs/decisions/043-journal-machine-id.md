# ADR-043: Keep the target machine id on a journal line

**Status:** Proposed
**Date:** 2026-12-16

**Status note (2026-12-22):** the owner answered "Later" on 2026-12-19. No stable id is kept. A line can now hold the [resolved machine name](../../primitives/journal/README.md) as `target`, which a later machine can reuse.

## Context

The Journal needs a location and a machine filter. Its metadata excludes arguments. A name from a request can contain private text and can later identify a different machine.

## Decision

After owner approval, let the engine supply an optional stable id from the resolved target. Omit it for an unresolved target, a fleet action or an earlier line. Never copy a request field. Review remote visibility before enabling this.

## Consequences

The journal would expose associations between calls and machines for the retention period. The store and wire descriptions would change. This proposal leaves the current lines without a machine.
