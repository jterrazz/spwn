# ADR-018: A sandbox is a file of the project

**Status:** Proposed
**Date:** 2026-11-30

Sandboxes are a draft. No `sandboxes` command ships. See [the running commands](../reference/commands.md).

## Context

A sandbox is a place where agents run together. Agents, skills and teams are files of the project, each `<kind>/<name>.yaml` written through the one door of `packages/core/engine/system`. A sandbox needs a place to be declared too.

## Decision

A sandbox is one file of the project, `sandboxes/<name>.yaml`, `kind: sandbox`, holding the machine it is on, none for This Mac, its agents, the first of which leads, and the folders of the machine it shares, each an absolute clean path.

`create` writes it where no name is, `edit --name` writes it under the new name then removes the old one held to what was read, and `delete` removes it after its name is typed again. Nothing else is written. An agent a sandbox names must be one of the project. Every command acts on the machine `--on` names, This Mac without it, and reaches a sandbox on that machine alone. Running a sandbox is placing agents in it, which belongs to `agents start --sandbox`. Until that verb exists no sandbox runs, and `enter` and `logs` refuse one that is there.

## Consequences

- A sandbox is read, diffed and shared as any file of the project, and the Library can carry one as it carries a skill.
- `--agent` and `--workspace` are given once per agent and once per folder.
- What "runs" means, and what `enter` opens, is decided with `agents start`.
