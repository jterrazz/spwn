# ADR-018: A sandbox is a file of the project

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-22):** sandboxes are a draft. No `sandboxes` command ships. See [the running commands](../reference/commands.md).

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner accepted every PROPOSED command of the target command line on 2026-11-30, the seven `sandboxes` commands among them: the old program's place where agents run together, under a new word. The old program declared that place in the project's file and ran it as a container; containers are gone, and the brick's own page said where a sandbox is declared was not settled. Agents, skills and teams are already files of the project, each `<kind>/<name>.yaml` written through the one door of `core/engine/system`.

## Decision

A sandbox is one file of the project, `sandboxes/<name>.yaml`, `kind: sandbox`, holding the machine it is on, none for This Mac, its agents, the first of which leads, and the folders of the machine it shares, each an absolute clean path. `create` writes it where no name is, `edit --name` writes it under the new name then removes the old one held to what was read, and `delete` removes it after its name is typed again; nothing else is written. An agent a sandbox names must be one of the project, asked of the agent brick. Every command of the sandboxes acts on the machine `--on` names, This Mac without it, asks the fleet that the machine is one, and reaches a sandbox on that machine alone. Running a sandbox is placing agents in it, which belongs to `agents start --sandbox`; until that verb exists no sandbox runs, and `enter` and `logs` refuse one that is there.

## Consequences

- A sandbox is read, diffed and shared as any file of the project, and the Library can carry one as it carries a skill.
- `--agent` and `--workspace` are given once per agent and once per folder, as the target command line says; the kernel holds a flag of many values in the order typed.
- What "runs" means, and what `enter` opens, is decided by the lot that writes `agents start`.
