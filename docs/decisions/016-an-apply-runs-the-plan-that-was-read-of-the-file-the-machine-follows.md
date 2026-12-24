# ADR-016: An apply runs the plan that was read, of the file the machine follows

**Status:** Proposed
**Date:** 2026-11-30

## Context

The Machinefile is your file, and no command writes it. A plan is shown and then approved, and the file or the machine can change between the two: the yes was given to the plan read, not to the one that would run.

## Decision

- A machine follows one file by its path. `machinefile follow` records it once the file reads as a document of keys this build owns, and applies nothing. `machinefile unfollow` asks first and removes nothing. The file is never copied.
- `plan`, `diff` and `apply` with no file named read the file followed. A machine that follows none is refused, `machinefile.follows-none`, never handed a file by a default name.
- Every plan answers a digest of the machine, the file and every step in its order. `apply --seen <digest>` runs that plan or nothing: a plan that changed since is refused, `machinefile.plan-changed`, before any step runs and before root is asked. An apply with no digest shows its plan with its digest, `machinefile.unseen`, and runs nothing.
- `diff` is the plan read key by key, present or changed, and never acts. `--files` names the files each step would write, or why a step cannot say them.
- What an apply brought is recorded. `apply --remove` takes back what the file no longer lists, bounded by that record.

## Consequences

- A face that shows a plan before a yes hands its digest to the apply, and the yes holds for that plan alone.
