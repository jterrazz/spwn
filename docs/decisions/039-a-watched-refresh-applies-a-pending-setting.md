# ADR-039: A watched refresh applies a pending setting

**Status:** Proposed
**Date:** 2026-12-16

## Context

A stopped machine can miss an inherited choice. Its next read must show what remains to apply. A kernel call marked `reads` promises that no machine changes. A level must never run unattended.

## Decision

Keep `settings.levels` and `settings.show` read-only. Report a missed change as `pending`. Use `settings.refresh`, marked `acts`, for the next watched read that applies a pending choice. The face shows the command and the result. The answering engine reaches only its own machines. A level cannot authorize an admin step.

## Consequences

Inspection can run unattended. The face must request the watched refresh explicitly. A machine that is never refreshed may remain behind. Removing a level still requires confirmation. Public choices and the last inherited value per creation survive reset. The new store starts empty on upgrade.
