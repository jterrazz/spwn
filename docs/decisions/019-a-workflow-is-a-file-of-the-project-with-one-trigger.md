# ADR-019: A workflow is a file of the project, with one trigger

**Status:** Proposed
**Date:** 2026-11-30

Workflows are a draft. No `workflows` command ships. See [the running commands](../reference/commands.md).

## Context

`workflows run` runs a workflow once, now, as its trigger would. A run reads a workflow before anything else, so the workflow needs a form on disk. Agents, skills, teams and sandboxes are files of the project, each read through the one door of `packages/core/engine/system` ([ADR-018](018-a-sandbox-is-a-file-of-the-project.md)).

## Decision

A workflow is one file of the project, `workflows/<name>.yaml`, that opens with `kind: workflow` and holds four things: the `agent` it starts, the `machine` that agent works on, what starts it under `on`, and the `task` it gives. Its name takes lowercase letters, digits and dashes, starts with a letter, is at most 63 long and is no verb of `workflows`.

`on` names exactly one trigger, `clock: <cron>` or `watch: <folder>`. A watched folder is a clean path relative to the project that never climbs out of it. A trigger that breaks these is refused before any agent is placed. The file is read through the Files door alone, and a run writes nothing of its own.

## Consequences

- A workflow is read, diffed and shared as any file of the project, and the Library can carry one as it carries a skill.
- A run never reads outside the project: an absolute or climbing watch is refused by its letters, before anything is opened.
- Runs belong to the engine and end with it: there is no daemon and no job of the system.
- A second trigger on one workflow is a change of this format, so of this record.
