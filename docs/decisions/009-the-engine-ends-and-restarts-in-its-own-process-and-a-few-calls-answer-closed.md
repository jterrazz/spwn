# ADR-009: The engine ends and restarts in its own process, and a few calls answer closed

**Status:** Proposed
**Date:** 2026-11-30

## Context

The engine is a child of the app, held by its stdin, and the command line never starts one. Quitting must leave the machines running. A restart must not lose a call the engine already took, and the app would see a new process as the engine dying. `logs` and `doctor` matter most when Spwn is closed or broken, which is exactly when no engine answers.

## Decision

- `engine.quit` and `engine.restart` touch no machine. The engine takes no new connection, ends its watches and waits for every call it took to answer. A quit then ends the run. A restart releases the socket and the lock and `exec`s its own program with its own words and environment, so the pid and the stdin the app holds stay the same.
- A plain quit asks for no list of machines, so it closes even when the program that runs them does not answer. `quit --stop-machines` lists the machines the engine runs itself and stops each one in the order of its name, its disk kept. A list that cannot be read (`engine.machines-unread`) or a machine that refuses (`engine.machine-kept`) keeps Spwn open.
- The engine writes its own log, `logs/engine.log` in its state folder, with the same checks as its lock. Each line records an opening, a quit, a restart, a close, or a call that failed, by its failure code alone.
- `status`, `doctor`, `logs`, `uninstall` and `memory dump` are the calls [answered with Spwn closed](../../apps/engine/alone.ts), in the command line's own process, with the engine's own checks. Every other command says `not-open`.
- `doctor` judges the PATH of its caller when the caller sends it, never the one of the process that answers. It writes nothing.
- `--plan` is machinery of the kernel: a call bound with a plan answers it and changes nothing. `restart` and `quit` have one. A call with no plan refuses `--plan`.
- `open` is a command of the command line, never a call: it asks macOS to start the app, and the app starts the engine.

## Consequences

- While the app is open, it starts its engine again within seconds of a quit. The answer and the plan of a quit say so.
- A restart loads the program from its file, so a program replaced on disk comes back under the same pid.
- A caller that sends no PATH is told nothing of it.
