# ADR-056: A machine enters another through its own door

**Status:** Proposed
**Date:** 2027-01-01

## Context

A machine with `machines:use` may run commands in the others
([ADR-051](051-the-owner-gives-a-machine-its-scopes.md)), but its door carried only requests
and answers, and let it look only ([ADR-055](055-a-machine-asks-spwn-through-a-private-socket.md)).
A key kept in the machine, or the address of the other one, could be used outside Spwn.

## Decision

- The connection of the door holds two more sockets beside `engine.sock`. `pipe.sock` carries one
  session to the SSH server of another machine. `agent.sock` signs its login.
- In a machine, `spwn machines exec` and `ssh` run the same `ssh` as on the Mac, through these two.
  The machine is told the public host key of the other one, and no address, path or secret.
- The gate judges the machine that asks and the one it names before anything is dialled. It asks
  again at each signature.
- The agent signs for a machine only a login that names the host it is for
  (`publickey-hostbound-v00@openssh.com`): the pinned host key of the machine the gate allowed, and its
  one user. The plain `publickey` login, which names no host, is never signed for a machine. One login
  is signed for each session, which must be open now, asked by the same machine, with what that host
  key signed among its first bytes.
- Both ends need OpenSSH 8.9 or later, the first that writes such a login. An older one is named with
  its version, and nothing weaker is tried. `cp` needs neither.
- The three sockets are behind the one guard of the door's connection (ADR-055). While a session the gate
  allowed is open, that connection has the share of time of a command, then that of a door again.
- `cp` runs in the engine as on the Mac. A path with no machine is of the machine that asks, never
  of the Mac.
- A session, a copy, a watch and a call that waits its turn are cut when the scope they need is
  withdrawn, when either machine is deleted or made again, and when the other one is given a secret.
- Each session and each `cp` a machine asks is one line of its Journal: who, what, which machine.
  `exec` and `ssh` are one word there, a session: the engine carries both encrypted, and takes no
  machine's word for which it was. A copy between two others names both, and one that was cut has its
  own line. What was refused or failed is a line too, with its reason.
- No session opens in a machine whose host key is also another's, whatever the scope, the secrets or
  the state of that other: a login signed for one would open both. A record of this Mac that cannot be
  read counts as such a machine.

This replaces two points: in ADR-055, that only what needs `machines:view` passes; in
[ADR-052](052-an-act-a-machine-asks-is-written-as-its-own.md), that a command or a session a
machine opens leaves a line only when it is refused.

## Consequences

- The line of a session says it was opened. The engine carries it encrypted, so it knows neither the
  exit code nor whether the machine ran one command or a shell.
- Who enters a machine may leave a program there, which stays after the scope is withdrawn. Remake
  the machine to be sure. A cut ends what ran at a terminal, as SSH hangs it up. A command with no
  terminal keeps running: SSH tells it nothing, and the engine carries the session encrypted, so it can
  send no signal. To end it, the engine would enter the machine itself and look for the programs of that
  session. Linux alone shows them, and a program can hide from it.
- Someone who is root in the machine that asks and in the one it may enter holds both ends of a
  session. They can write the session id of a third machine under the host key they hold, show it in the
  pipe and bind the agent with it: the engine cannot compute a session id, since it never holds the
  secret of the exchange. What they get is one signature that names the host key they already hold. The
  SSH server of the third machine refuses it, and the name of the method is signed too, so it cannot be
  turned into a plain login.
- A machine that starts for the first time has no host key on record until Spwn reads it. In those
  moments, a twin of its image is not yet seen as one.
- The public half of the device key can be read in a machine. It opens nothing.
- Machines made from one image before Spwn gave each its own host key may share one, so `exec` and
  `ssh` between them are refused until one is made again, which gives it a key of its own. `cp` still
  works: the engine dials it and the agent signs nothing.
- A cut closes the connection, and `ssh` says only that it broke. The command line then asks the same
  call again and prints the refusal it meets, so that refusal is one more line of the Journal.
- A machine that holds a session may flood its door with it, and takes up to half of the time of the
  engine instead of a tenth. Sessions of several machines and the commands of the Mac share three
  quarters, so a copy beside a flood goes on, slower, and a session that takes under a hundredth of
  the time waits for no other. Withdraw the scope to end it.
- A session ends when the engine ends or restarts, as it goes through it.
- Reopen this if a machine must reach another with no engine between them.
