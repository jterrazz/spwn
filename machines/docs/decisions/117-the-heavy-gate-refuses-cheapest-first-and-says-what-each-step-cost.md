# ADR-117: The heavy gate refuses cheapest first, and says what each step cost

**Status:** Proposed
**Date:** 2026-11-29

[ADR-066](066-a-commit-owes-that-it-builds-and-lints-a-lot-owes-the-gate.md) gave a lot's tip the full gate. This record decides the order that gate runs its steps in, when it stops, what it prints about their cost, and who owns the list of steps. The commands are [Test](../guides/test.md#the-steps-of-ccsh)'s.

## Context

The heavy tier of `cc.sh` ran every step whatever an earlier one returned, in the order they were written: format, vet and lint, then generate, the Go tests, both `make lint`, the build and the stories. A commit red on a lint finding paid the whole run before it read `RED`, and the architecture rules ran inside the Go tests, behind the story slot. The architecture panel of 2026-11-29 counted 47 of 58 reds that named format or lint alone.

No run said what a step cost: a `VERDICT` carried one `took=` for the commit. And the list of steps had three copies (the blocks of `cc-remote.sh`, the names `cc-verdict.py` matched, a sentence of the guide), so a session that wanted one step rebuilt the list by hand: on 2026-11-28 such a list ran 31 `website` spec files the gate filters out, twice.

The race run was one unnamed line of `make test`, so only the cold gate and CI ran it.

## Decision

- **The step list has one owner**, the `STEPS` line of `scripts/gates/cc-remote.sh`. `--steps` prints it, `ONLY` selects from it, `cc.sh` refuses a name it does not hold, and `test.sh` proves `cc-verdict.py` judges every step of it. One step is run alone through the gate, never through a list written elsewhere, and such a run never prints the full gate's verdict: its words are `PARTIAL-GREEN`, `PARTIAL-FLAKE` and `PARTIAL-RED`, with `only=<steps>`.
- **The cheapest refusals run first**: `GOFMT`, `VET`, `LINT`, `MAKELINT`, `ROOTLINT`, `ARCH`, none of them behind the story slot. The heavy tier runs all six, then stops if one is red; the later steps (`GEN`, `GOTEST`, `RACE`, `BUILD`, `STORIES`) are reported as not run.
- **Nothing is dropped.** A green commit runs every step it ran before, and a red later step stops nothing: a `FLAKE` is judged only on a commit whose every step ran.
- **Every step is timed and named.** Each prints its name, exit and seconds, the waits and the setup apart from the steps, and a run keeps the table as `<label>-cc.steps.tsv`.
- **The race run is a named step.** `make race` owns the command, `make test` calls it, and the heavy tier runs it as `RACE`.

## Consequences

- A lint red costs the early steps, not the whole gate; the first measured run is in the pull request that proposes this record.
- A commit red on an early step does not learn in that run whether its stories pass: it is fixed, then run again.
- `MAKELINT`, `ROOTLINT` and `ARCH` now run before `make generate` instead of after it. On a green commit the tree is the same, since generate leaves the commit's tree; on a drifting commit they judge the commit's own files, not the regenerated ones.
- The heavy tier is longer by `RACE`, and its green says one thing more.
- The race run still covers `TestWorldMac` alone. Every Go package under `-race` is the panel's target and is not decided here: `go test -race ./apps/engine/engine/process/` is red today (`TODO.md`).
- `cold-gate.sh` and `desktop-proof.sh` are not timed step by step by this record.
- Rejected: stopping at the first red step, which names one finding per run where six cost little together; stopping after a red `GEN`, which would let a drift flake's rerun turn a commit green whose tests never ran.
