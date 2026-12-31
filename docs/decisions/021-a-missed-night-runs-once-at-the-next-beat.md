# ADR-021: A missed night runs once, at the next beat of the engine

**Status:** Superseded by [ADR-049](049-a-machine-changes-only-when-its-file-is-applied.md)
**Date:** 2026-11-30

## Context

A machine that follows a Machinefile can be updated every night, at an hour you set: `machinefile follow --nightly HH:MM`. The update is a job of the engine, run at its beats, so only while the engine runs. A Mac asleep or Spwn closed at the hour misses it. Skipping every missed night leaves such a machine behind for good, and running each of them repeats one update.

## Decision

- The night is taken at the first beat of the engine at or after the hour. Nights missed while the engine did not run are taken as one night, at its first beat after it runs again.
- Setting or changing the hour runs nothing: the night that last came is taken as passed.
- A night is written before it runs, so a night that fails is not run again before the next one.
- A night takes nothing back, and a plan with an admin step runs nothing at night, `machinefile.night-refused`: nobody is there to give the rights.

## Consequences

- A machine whose engine runs once a week is updated once that week, at its first beat.
- A failed night waits for the next night, or for an apply by hand.
- Nothing wakes the machine for a night.
