# ADR-019: A workflow is a file of the project, with one trigger

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-22):** workflows are a draft. No `workflows` command ships. See [the running commands](../reference/commands.md).

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner accepted `workflows run` with the other PROPOSED commands of the target command line on 2026-11-30: "Run a workflow once, now, as its trigger would", in place of the old `spwn automation daemon`, since Spwn runs workflows while it is open. A run reads a workflow before anything else, so the workflow needs a form on disk, and nothing had decided it. Agents, skills, teams and sandboxes are already files of the project, each `<kind>/<name>.yaml` read through the one door of `core/engine/system` ([ADR-018](018-a-sandbox-is-a-file-of-the-project.md)).

## Decision

A workflow is one file of the project, `workflows/<name>.yaml`, that opens with `kind: workflow` and holds four things: the `agent` it starts, the `machine` that agent works on, what starts it under `on`, and the `task` it gives. Its name takes lowercase letters, digits and dashes, starts with a letter, is at most 63 long and is no verb of `workflows`, so it is always one file and never read as a verb. `on` names exactly one trigger, `clock: <cron>` or `watch: <folder>`, never both and never none; a watched folder is a clean path relative to the project that never climbs out of it. A trigger that breaks these is refused before any agent is placed. The file is read through the Files door alone, and a run writes nothing of its own.

## Consequences

- A workflow is read, diffed and shared as any file of the project, and the Library can carry one as it carries a skill.
- A run never reads outside the project: an absolute or climbing watch is refused by its letters, before anything is opened.
- Runs belong to the engine and end with it: there is no daemon and no job of the system. A clock or a watch that fires a run by itself, and the run handing its agent the task, are the lot that writes them.
- A second trigger on one workflow is a change of this format, so of this record.
