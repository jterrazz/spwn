# machinefile

The file that declares a machine, read key by key, planned, compared, followed and applied.

| To trace                  | Start with                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| Where a value came from   | [File chain](internal/application/chain.ts) and [resolved leaves](internal/domain/leaves.ts)      |
| The order of work         | [Planning](internal/application/planning.ts) and [selection](internal/application/picking.ts)     |
| What a person approved    | [The plan shown](internal/application/shown.ts) and [admin steps](internal/application/rights.ts) |
| What ran and what remains | [Execution](internal/application/carry.ts) and [history](internal/application/history.ts)         |
| When a machine updates    | [The schedule](internal/application/night.ts) and [nightly work](internal/application/nightly.ts) |

## Owns

- [Calls](contract/machinefile.ts) to inspect, plan, compare, apply, update and follow a file.
- The order in which the owners of its keys contribute steps, including dependencies,
  notices and any work to take items back.
- Exclusion between apply, update and nightly work on the same machine in one engine.

## Never

- Installs something just because the machine starts following a file.
- Takes an item back merely because the machine stops following a file.
- Starts apply steps after a mismatch in the [plan digest](internal/application/shown.ts).

## How does inspection differ from execution?

| Question                       | Call                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------- |
| Which file supplies a value?   | `machinefile.explain` reads the chain.                                          |
| Can the file be planned?       | `machinefile.validate` checks the file and plan.                                |
| Where does the machine differ? | `machinefile.diff` gives rows by key. `--files` describes writes at file level. |
| What work would run?           | `machinefile.plan` shows the steps and digest for an ordinary apply.            |
| What may run now?              | `machinefile.apply` checks the target, selection, digest and consent.           |

A machine following a file can apply only that file. A removal includes additional
work and has its own preview. [Approve a change](../../../docs/guides/approve-a-change.md)
walks through the command line.

### Which keys run?

Use `spwn machinefile explain --on dev` to trace `extends`. A nearer file wins
for a whole key, or for each leaf of a key that merges by leaf. Conflicting
values from unrelated parents can make the chain unreadable. Resolve the conflict
before applying.
Check the [resolution rules](internal/domain/leaves.ts) when adding a key.

Keep `--phase` the same on plan and apply. The phases are `image`, `boot` and
`apply`, which is the default. Omitting `--only` takes all work in that phase.
Select whole keys with work in the same comma-separated order on both commands.
The digest includes the selection, the total number of rows with work and
the shared source pins. Dependencies still determine execution order.

If you want none of the keys, skip apply. A manual selection leaves the
followed file intact. Edit that file for a lasting exclusion.

## What survives a failed step?

The failure stops the rest of that key and blocks work that depends on it.
Independent keys can finish. A lost admin guard stops the whole plan.
The applied record is kept for completed keys. Read the next plan before trying again.

| Boundary                                                              | Proof                                         |
| --------------------------------------------------------------------- | --------------------------------------------- |
| Selection includes a whole key and its dependencies must be satisfied | [Picked plans](specs/machinefile/picked/)     |
| Changes to pinned inputs can invalidate approval                      | [Pins](specs/machinefile/pinned/)             |
| Removal has separate consent                                          | [Taking work back](specs/machinefile/remove/) |
| A failed dependency prevents later work                               | [Waiting keys](specs/machinefile/waits/)      |
| Authorization is settled before admin work starts                     | [Admin plans](specs/machinefile/root/)        |

## When is a file followed?

Following remembers a path. A chain's `update-at` sets a local hour or `never`
and conflicts with either explicit schedule flag. Without a declaration,
`--nightly 03:00` sets an hour and `--no-nightly` clears it on follow.
Passing neither keeps the saved hour. An hour in the file takes precedence
over that saved hour. Removing the declaration can reveal the old hour.

**A scheduled run requires no new human review.** While the engine is
running, the [nightly job](internal/application/machinefile.ts) can update
items and then plan the whole current followed file for the `apply` phase.
It supplies its own digest, with no `--only` and no `--remove`. Work can
include keys skipped by hand and values changed by [a source update](../../../primitives/library/README.md).
The job does not run `sources update`. It cannot authorize admin steps.
If any remain in the apply plan, it refuses that apply as a whole.

Set `update-at: never` to turn the schedule off in the file. The
[nightly cases](specs/machinefile/nightly/) cover timing and refusals.
[Automatic disk deletion](../../engine/rules/README.md) has its own switches.
