# ADR-016: An apply runs the plan that was read, of the file the machine follows

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The Machinefile is the owner's file: the schema system's fourth decision says Spwn never rewrites it, and the command line's section 6 says no command writes it. Today's engine bound a machine to a file by copying it into its own folder (its command line's `init --machinefile` and `apply --machinefile`), and read a file named after the machine when none was bound. His answer to the command line's question 12 refused that binding in passing: an apply against a machine that follows another file is refused, with `machinefile follow` as the way. The desktop shows a plan in a sheet and applies it after a yes, and the file or the machine can change between the two: the yes was given to the plan read, not to the one that would run.

## Decision

- A machine follows one file by its path, kept in the history `follows` of `core/machine/machinefile`. `machinefile follow` writes it once the file reads as a document of keys this build owns, and applies nothing; `machinefile unfollow` writes it empty, asks first, and removes nothing. Nothing is copied, and no call of the brick writes the file.
- `plan`, `diff` and `apply` with no file named read the file followed; a machine that follows none is refused, `machinefile.follows-none`, never handed a file by a default name.
- Every plan answers a digest: the first 8 bytes of the SHA-256 of the machine, the file and every step in its order. `apply --seen <digest>` runs that plan or nothing: a plan that changed since is refused, `machinefile.plan-changed`, before any step runs and before the rights of root are asked. An apply with no digest reads its plan first and runs nothing: it shows that plan with its digest, `machinefile.unseen`, and the yes is that digest given back, so the digest of what runs is the digest shown.
- `diff` is the plan read key by key, present or changed, and never acts; `--files` names the files each step would write, or why a step cannot say them.

## Consequences

- A face that shows a plan before a yes (the desktop's confirm sheet, a person reading `machinefile plan`) hands its digest to the apply, and the yes holds for that plan alone.
- `--seen` is a flag the command line's target list does not carry yet: its line in `COMMANDS.md` is owed by the programme.
- Removing what a file no longer lists stays owed: a key gives the steps that bring a machine to its document, never the ones that take back what an apply made, so `apply --remove` waits for a ledger and for keys that can say their removal.
