# ADR-055: A machine enters another through its own door

**Status:** Proposed
**Date:** 2027-01-01

## Context

A machine with `machines:use` may run commands in the others
([ADR-051](051-the-owner-gives-a-machine-its-scopes.md)), but its door carried only requests
and answers, and let it look only ([ADR-054](054-a-machine-asks-spwn-through-a-private-socket.md)).
A key kept in the machine, or the address of the other one, could be used outside Spwn.

## Decision

- The connection of the door holds two more sockets beside `engine.sock`. `pipe.sock` carries one
  session to the SSH server of another machine. `agent.sock` signs its login.
- In a machine, `spwn machines exec` and `ssh` run the same `ssh` as on the Mac, through these two.
  The machine is told the public host key of the other one, and no address, path or secret.
- The gate judges the machine that asks and the one it names before anything is dialled. It asks
  again at each signature.
- The agent signs only the login of a session that is open now, asked by the same machine, whose
  first bytes hold what the pinned host key signed. Any other request gets nothing.
- `cp` runs in the engine as on the Mac. A path with no machine is of the machine that asks, never
  of the Mac.
- A session, a copy and a followed log are cut when the scope is withdrawn, or when either machine is
  deleted or made again.
- Each `exec`, `ssh` and `cp` a machine asks is one line of its Journal: who, what, which machine.
  The words of a command are never in it.

This replaces two points: in ADR-054, that only what needs `machines:view` passes; in
[ADR-052](052-an-act-a-machine-asks-is-written-as-its-own.md), that a command or a session a
machine opens leaves a line only when it is refused.

## Consequences

- The line of a session says it was opened. The engine carries it encrypted, so it knows neither the
  exit code nor whether the machine ran one command or a shell.
- Who enters a machine may leave a program there, which stays after the scope is withdrawn. Remake
  the machine to be sure.
- The public half of the device key can be read in a machine. It opens nothing.
- Machines made from one image may share the host key of that image, so a host key alone does not tell them
  apart. The engine dials the address it proved, and machines do not reach each other's network. One that
  could reach a third machine of the same key might pass it a login meant for itself.
- A secret granted to a machine while another is inside does not end that session. No new one opens.
- A session ends when the engine ends or restarts, as it goes through it.
- A copy between two other machines names only the one written to.
- Reopen this if a machine must reach another with no engine between them.
