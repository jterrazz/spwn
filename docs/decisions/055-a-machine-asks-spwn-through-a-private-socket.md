# ADR-055: A machine asks Spwn through a private socket

**Status:** Proposed
**Date:** 2027-01-01

## Context

Each machine has its scopes ([ADR-051](051-the-owner-gives-a-machine-its-scopes.md)) and
nothing in it can ask anything. A port on the Mac would be open to every machine and every
program. A key kept in the machine could be copied out of it.

## Decision

- The engine opens one SSH connection to each machine that runs, for this alone, under the
  pinned key. Through it, the sshd of the machine holds one socket,
  `~/.local/state/spwn/door/engine.sock`, that leads back to the engine. No port opens on
  either side.
- The caller is the creation whose disk the engine proved before it opened the socket. It is
  held beside the connection on the Mac. Nothing the machine writes names it.
- The folder is `0700`, the socket `0600`, both of `admin`. The engine reads them back at each
  opening.
- The door opens after each start. Whatever fails later, a cut in the middle of an opening
  included, is tried again, later each time up to five minutes. Only what stays true shuts the
  door until the next start: another disk, no proof of its disk, no pinned key, no program for
  the machine, no room for it. `spwn machines show` says why.
- Deleting the machine closes its connection, its calls and its watches at once.
- The next opening ends the process of sshd the last one left, told by its number and the
  instant it began. Spwn writes no setting of sshd for this.
- Only what needs `machines:view` passes, whatever scope the machine holds. The
  gate refuses the rest, so the journal counts each refusal
  ([ADR-052](052-an-act-a-machine-asks-is-written-as-its-own.md)). What goes past a
  limit is refused before the gate and writes nothing to the journal.
- A machine has its own limits on calls, connections, bytes, silence and watches, and causes
  few lines of the log. What it writes is shown inert, on one line, cut short.
- The administrator of a machine owns its sshd, so what that sends is hostile. One guard stands
  on every SSH connection to a machine, in the link: it ends a connection that breaks the
  protocol where ssh2 would loop, throw or keep bytes without end, caps what waits, and gives
  each connection a share of the engine's time. It wraps two internals of ssh2, from outside,
  and ssh2 is pinned.
- The program laid in a machine is the only one that looks for this socket, because its build
  says so. It never asks an engine of the machine, nor starts one.

## Consequences

- `spwn machines list` prints the whole fleet in a machine, with the command of the Mac.
- Any program of `admin` in a machine can ask what the machine may. Another account cannot.
- A build with no program for machines opens no door. One built from source is such a build.
- If the engine never returns after a silent cut, the old process of sshd stays until the
  system of the machine ends its connection.
- With its door shut, `spwn` in a machine says to look on the Mac. A Spwn installed there keeps
  its own command, which asks its own engine.
- A new version of ssh2 that renames what the guard wraps fails the tests of the link.
- A machine started outside Spwn has its door at the next start by Spwn, or of the engine.
- Reopen this if a system we support ships an sshd that refuses such a socket.
