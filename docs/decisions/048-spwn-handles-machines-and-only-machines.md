# ADR-048: Spwn handles machines, and only machines

**Status:** Proposed
**Date:** 2026-12-30

Supersedes [ADR-018](018-a-sandbox-is-a-file-of-the-project.md) and
[ADR-019](019-a-workflow-is-a-file-of-the-project-with-one-trigger.md).

## Context

Spwn makes a machine from a file and keeps it as the file says. The repository
also described AI agents, teams, projects and workflows as things of Spwn. None
of them ran. They took a place in the window, in the list of commands and in
the rules, so a newcomer could not tell what Spwn does.

## Decision

Spwn handles machines: this Mac, and the virtual machines it makes. Everything
in the repository serves one of them.

An AI agent is a program, as Git is. A plugin installs it in a machine, with its
skills and its MCP servers. Spwn has no agent, team, project or workflow of its own.

## Consequences

- The program, its window and its manual say one thing, and what they show works.
- Another product can drive Spwn from outside, through its commands.
- Code and pages that serve no machine are refused, even as a draft.
- What a machine needs from an agent stays: its install, its skills, its servers.
- Reopen this if people who use machines ask for something no plugin can give them.
