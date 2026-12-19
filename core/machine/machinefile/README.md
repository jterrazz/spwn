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
- Runs an apply whose digest no longer describes the plan.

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

A followed chain can declare `update-at` as a local time or `never`. An explicit
schedule on the follow command conflicts with a schedule declared in the file.
The [nightly specs](specs/machinefile/nightly/) cover how the engine chooses the hour.
The night cannot obtain admin approval. A scheduled update gives no permission
to [delete a machine or image](../../engine/rules/README.md).
