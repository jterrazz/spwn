# ADR-009: The engine ends and restarts in its own process, and two calls answer closed

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The command line owes `quit`, `restart`, `logs` and `doctor`. The engine is a child of Spwn Next, held by its stdin, and the command line never starts one. Quitting must leave the machines running, as the command line review decided (Q7). A restart must not lose a call the engine already took, and Spwn Next holds the engine's stdin, so it would see a new process as the engine dying. `logs` and `doctor` matter most when Spwn is closed or broken, which is exactly when no engine answers.

## Decision

- `engine.quit` and `engine.restart` are calls of the core. They touch no machine and ask a `Process` they are handed to end. The engine then takes no new connection, ends its watches, and waits for every call it took to answer. A quit then ends the run. A restart releases the socket and the lock, goes back to the folder it started in, and `exec`s its own program with its own words and environment, so the pid and the stdin Spwn Next holds stay the same.
- The engine writes its own log, `logs/engine.log` in its trusted folder, through the descriptor and with the same checks as its lock. Each line records an opening, a quit, a restart, a close, or a call that failed, by its failure code alone.
- `engine.logs` and `engine.doctor` read that folder with the engine's own checks and write nothing. The core lists them apart, in `Alone`. When nothing answers on the socket, the command line answers those two in its own process, by the same code, and refuses every other call with `not-open`.
- `--stop-machines` and `--follow` are marked owed: the kernel has no switch, and the fleet has no stop.

## Consequences

- Quitting cannot stop a machine until a `--stop-machines` lands with a machine stop.
- A restart reloads the program from its file. A program replaced on disk comes back as the new build under the same pid, which is the upgrade path that `engine.upgrade` will need.
- The desktop app still has to quit itself when its engine ends on a quit. Until it does, Spwn Next stays open with no engine.
- `doctor` checks only what it can read without the engine and without the environment. PATH shadowing and the links to paired Macs wait for a door that may read them.
