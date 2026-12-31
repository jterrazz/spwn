# ADR-049: A machine changes only when its file is applied

**Status:** Proposed
**Date:** 2026-12-31

Supersedes [ADR-021](021-a-missed-night-runs-once-at-the-next-beat.md).

## Context

A machine that followed a file could be updated every night, at an hour set with
`machinefile follow --nightly` or with the key `update-at`. The change came with
nobody there to read the plan. It needed rules of its own for a missed night, an
interrupted one, a step nobody could approve and a source that had moved. A person
could not tell from the plan they read what would run later.

## Decision

- A machine changes only when a person, or something they ran, applies its file.
- Following a file remembers which one it is. It runs nothing, now or later.
- The hour an earlier version kept is read and ignored. No later version may run it.
- `update-at` stays a valid key, whatever its value. It does nothing, and
  `machinefile validate` says it can be deleted.
- The rules are not a file, and a person turns each one on. They keep running at the
  hour of the upkeep, 03:00 unless `spwn upkeep set --at` says otherwise. `update-at`
  no longer moves that hour or stops them.

## Consequences

- What you approved is all that runs. A machine you forget stays as it is, and is said to be behind.
- An apply every night is still possible, as a script of your own that calls `spwn machinefile apply`.
- A machine whose file said `update-at: never` loses that stop. A rule turned on
  for every machine now runs there too, until you turn it off for that machine.
- An earlier version of Spwn, put back, still reads the hour it kept.
- Reopen this if people ask for a schedule and can be shown, before it runs, what it will change.
