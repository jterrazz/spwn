# ADR-023: A key of the core carries out its own steps, through the one authorization of the plan

**Status:** Proposed
**Date:** 2026-11-30

## Context

A Machinefile is a document of keys, and the core runs each key's steps itself, one by one: a step runs through the handle of the machine, and an admin step through the one port of root, asked once for the whole plan ([ADR-011](011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md), [ADR-016](016-an-apply-runs-the-plan-that-was-read-of-the-file-the-machine-follows.md)).

The keys `plugins` and `settings` cannot be run that way. An install of a plugin writes its record before its manager runs and reads the machine again after. A setting writes its blocks all or none, and keeps its value only once they landed. Run as plain steps, the same plugin would be installed with no record, and a removal could not be bounded by what Spwn installed. Teaching the Machinefile those records would make two owners of each.

## Decision

- A key may answer, in place of its plan and its removals, one prepared plan: the steps it shows, the removals of the items the core handed it, and the act that carries out those steps and no other.
- The core shows, digests and asks root for those steps as for any key's. Once the plan is approved it hands the act, once, an `AsRoot`, which runs an admin step only if the plan named it with its exact command, once for each time it was named. Any other step is refused. The steps are held to the core's own copy, taken when the plan is read.
- The core still bounds a removal: it hands the key only the items its record lists and the file no longer does. A removal of any other item refuses the key's whole plan.
- Only a brick of the core gives such a key. The engine refuses an extension whose key does, so every step of an extension runs through the core, one by one.

## Consequences

- `plugins` and `settings` do from a file exactly what their own calls do. Each fact keeps one owner.
- The core sees the words of a carried key's plain steps in the plan, not their run.
