# workflow

What runs with no person asking: a workflow, kept as a file of the project, run by hand while Spwn is open.

## Owns

- A workflow, its name, the agent it starts, the machine that agent works on, what starts it and the task it gives: the file `workflows/<name>.yaml` of a project, `kind: workflow`, read through the door of `core/engine/system` alone ([ADR-019](../../../docs/decisions/019-a-workflow-is-a-file-of-the-project-with-one-trigger.md)).
- The call `workflows.run`, and every error code that starts with `workflow.`.

## Contract

- Imports: `core/kernel` and the contract of `core/engine/system`. Whether an agent is one of the project, and the placing of an agent on a machine, are asked of the agent brick by the program, which hands both.
- Imported by: a program, which composes it; the command line says `workflows`.
- For an extension: nothing yet; what a workflow may start is not designed.

A workflow starts by one trigger: `on: {clock: <cron>}`, or `on: {watch: <folder>}`, a folder of the project that never climbs out of it. Spwn runs workflows while it is open, in its engine, and a run ends when the engine ends: there is no daemon and no job of the system.

## Never

- A run outside the project: a watched folder that is absolute or climbs is refused before anything is placed.
- A file written: a run reads the workflow and asks the agent brick; it writes nothing of its own.

## What is a seed here

- `workflows run` places the workflow's agent on its machine through `agents start`, which is all a run can do until the agents' run half lands: then the run gives the agent its task. No clock and no watch fires a run by itself yet.
- `workflows list`, `show`, `logs` and `stop` are owed, with the workflows app, which the owner parked.
