# ADR-039: Last checks are refilled

**Status:** Proposed
**Date:** 2026-12-16

## Context

Health needs the last observations even when a machine is asleep. A new machine can reuse an old name. Checking one item tells us nothing about the age of its neighbours.

## Decision

Declare `checks.last` refillable and key each record by machine creation. A run can reconstruct every observation. Reset empties these records and leaves the kept memory stamp alone.

Keep the Machinefile name and UTC observation times alongside the overview rows. Publish each time under its check name in `observed`. A partial run replaces one row atomically. An undeclared name refuses with `checks.no-check` and leaves the last result intact.

## Consequences

Health reads one list per device. A machine without a result for the followed file has no run time. A full run refreshes the set after edits to the same file. Until then the rows describe earlier observations.
