# ADR-005: A removal by a system manager takes back only what it recorded adding

**Status:** Proposed
**Date:** 2026-11-30

## Context

A system manager that changes the machine as root removes every program that depends on one it removes. Unbounded, a removal would take the programs you already held along with those Spwn installed.

## Decision

An install records, before the manager runs, each program the machine does not already hold, naming the apps that hold it. Once the manager has run, interrupted or not, the machine is read again, and a recorded program it does not hold is let go. A record is written whole, to a new file renamed over the old one. One that is empty or unended is not read: the act that meets it is refused before anything runs as root.

A removal reads its simulation first and is refused, before anything runs, if the simulation lists any other program. An automatic removal of what a program pulled in never runs, so what it alone brought stays. A removal takes back the programs recorded for the app, each with the last app that holds it, only while the machine holds it. One you had before stays, and one another app holds stays while that app does.

This is the law of [ADR-001](001-an-effect-writes-a-file-of-its-own.md): an undo takes away what Spwn wrote, and nothing wider.

## Consequences

- The record outlives its program when a removal stops between the manager's run and the rewrite of the record. A program you then install by hand stays recorded, so a later removal takes it.
- A removal is an admin step, and it runs as root through the one port of `packages/core/engine/system`. In a guest Spwn made, it runs behind `sudo -n` and asks nothing. On a host, the plan names its admin steps and asks you once ([ADR-011](011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md)).
