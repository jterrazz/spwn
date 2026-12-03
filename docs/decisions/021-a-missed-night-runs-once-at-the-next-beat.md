# ADR-021: A missed night runs once, at the next beat of the engine

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A machine that follows a Machinefile can be updated every night, at an hour the owner sets: `machinefile follow --nightly HH:MM`. The approved words (`rework/cli-target/COMMANDS.md`, `machinefile follow`) say that the hour exists, not what happens to a night the program was not running for. Spwn has no program of its own that stays to wake for a night: the update is a job of the engine, run at its beats, so only while the engine runs. A Mac asleep or a program quit at the hour misses it.

Three answers were open: skip a missed night, run every missed night, or run the missed nights once. The program installed today weighed them in its ADR-096 (Q2) and recommended the third: "a slot missed while it was quit runs once at the next launch". That record lives in the legacy tree, which the migration deletes, so the rule needs a record of this tree.

## Decision

- The night is taken at the first beat of the engine at or after the hour. Nights missed while the engine did not run are taken as one night, at its first beat after it runs again.
- Setting or changing the hour runs nothing: the night that last came is taken as passed.
- A night is written before it runs, so a night that fails is not run again before the next one.
- A night takes nothing back, and a plan with an admin step runs nothing at night, `machinefile.night-refused`: nobody is there to give the rights.

## Consequences

- A machine whose engine runs once a week is updated once that week, at its first beat, never seven times in a row.
- A failed night waits for the next night, or for an apply by hand; it is never retried in a loop at each beat.
- Nothing wakes the machine for a night: a night needs the engine running, as every job of it does.
