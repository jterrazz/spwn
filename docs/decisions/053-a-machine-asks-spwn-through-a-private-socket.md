# ADR-053: A machine asks Spwn through a private socket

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
  opening. If one differs, or the disk or the program is not the expected one, the door stays
  shut and `spwn machines show` says why.
- The door opens after each start, and again after a cut, later each time up to five minutes.
  Deleting the machine closes its connection, its calls and its watches at once.
- The next opening ends the process of sshd the last one left, told by its number and the
  instant it began. Spwn writes no setting of sshd for this.
- Only what needs `machines:view` passes, whatever scope the machine holds. The
  gate refuses the rest, so the journal counts each refusal
  ([ADR-052](052-an-act-a-machine-asks-is-written-as-its-own.md)). What goes past a
  limit is refused before the gate and writes nothing to the journal.
- A machine has its own limits on calls, connections, bytes, silence and watches, and causes
  few lines of the log.
- In a machine, `spwn` asks this socket and never starts an engine.

## Consequences

- `spwn machines list` prints the whole fleet in a machine, with the command of the Mac.
- Any program of `admin` in a machine can ask what the machine may. Another account cannot.
- A build with no program for machines opens no door. One built from source is such a build.
- If the engine never returns after a silent cut, the old process of sshd stays until the
  system of the machine ends its connection.
- A machine started outside Spwn has its door at the next start by Spwn, or of the engine.
- Reopen this if a system we support ships an sshd that refuses such a socket.
