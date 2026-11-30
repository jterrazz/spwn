# ADR-009: The engine ends and restarts in its own process, and two calls answer closed

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The command line owes `quit`, `restart`, `logs` and `doctor`. The engine is a child of Spwn Next, held by its stdin, and the command line never starts one. Quitting must leave the machines running, as the command line review decided (Q7). A restart must not lose a call the engine already took, and Spwn Next holds the engine's stdin, so it would see a new process as the engine dying. `logs` and `doctor` matter most when Spwn is closed or broken, which is exactly when no engine answers. The command line also owes `open`, `quit --stop-machines`, `logs --follow`, `restart --plan`, and a doctor that sees another program shadow Spwn on PATH.

## Decision

- `engine.quit` and `engine.restart` are calls of the core. They touch no machine and ask a `Process` they are handed to end. The engine then takes no new connection, ends its watches, and waits for every call it took to answer. A quit then ends the run. A restart releases the socket and the lock, goes back to the folder it started in, and `exec`s its own program with its own words and environment, so the pid and the stdin Spwn Next holds stay the same.
- The engine writes its own log, `logs/engine.log` in its trusted folder, through the descriptor and with the same checks as its lock. Each line records an opening, a quit, a restart, a close, or a call that failed, by its failure code alone.
- `engine.logs` and `engine.doctor` read that folder with the engine's own checks and write nothing. With an engine open, the engine answers them like any call. With none, they go through the one gateway the command line has for a command declared `closed`, `Alone`, beside the memory's `memory dump`: the core names them in `Unheld`, so `Alone` answers them in the command line's process by the program's own calls, bound to the process and the log it composed, and takes no lock, so a folder of state that is not Spwn's own is still said and refused. Every other command says `not-open` when no engine answers.
- `logs` reads through one port, `Log`, whose adapter reads the engine's own log. With `--follow` it answers what is written after, as it comes, until it is interrupted. A follow, like a watch, never holds the engine open. The journal can take the port's place with no change to the call.
- `doctor` judges the PATH of its caller, never the one of the process that answers: the command line sends its own as `--path`, read through the engine's one adapter of the environment. It says when no program named like Spwn is on it (`install`), and when another one comes first (`path`). In the engine it also lists the machines, and says when the program that runs them does not answer (`hypervisor`); with Spwn closed that check is named among the ones that wait for it. It writes nothing.
- A plain quit lists no machine and asks nothing of the program that runs them, so it closes even when that program does not answer. `--stop-machines` lists the machines and stops each one that runs before the quit, its disk kept. The fleet gains a stop for it. A machine that refuses to stop refuses the quit, and Spwn stays open. A machine whose stop is refused, since another program keeps it, refuses the quit as `engine.machine-kept`: while the machines are the released Spwn's, each one that runs does, so `--stop-machines` refuses at the first of them until the hypervisor brick composes this engine's own.
- `--plan` is machinery of the kernel: a call bound with a plan answers it and changes nothing. `restart` and `quit` have one. A call with no plan refuses `--plan`.
- `open` is a command of the command line, never a call: it asks macOS to start Spwn Next, through the program the `cli` section names, and Spwn Next starts the engine.

## Consequences

- A restart reloads the program from its file. A program replaced on disk comes back as the new build under the same pid, which is the upgrade path that `engine.upgrade` will need.
- The desktop app still has to quit itself when its engine ends on a quit. Until it does, Spwn Next stays open with no engine.
- A caller that sends no PATH, such as the desktop app today, is told that no program named like Spwn is on it.
- The links to paired Macs still wait for a door that may read them.
- A quit asked to stop the machines that cannot list them refuses, `engine.machines-unread`, so Spwn does not close with a machine it was asked to stop still running; one that another program keeps refuses it the same way, `engine.machine-kept`.
- The adapter that starts the desktop app runs a program outside `core/engine/system`, named in the rule that holds that door until the brick is written.
- HYPOTHESIS (2026-11-30): `open --background` (`open -g -j`) starts Spwn Next with no window. One `spwn-next open --background` on a Mac with Spwn Next installed settles it.
