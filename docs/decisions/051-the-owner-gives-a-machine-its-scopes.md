# ADR-051: The owner gives a machine its scopes

**Status:** Proposed
**Date:** 2026-12-31

## Context

A machine will one day ask Spwn to act on other machines. What it may ask has to
be settled before it can ask anything. A Machinefile travels: it can be edited
from inside a machine, copied, or come from somebody else. A name travels too,
since a deleted machine leaves its name free for the next one.

## Decision

- A Machinefile asks with `spwn: { scopes: [...] }`. The scopes are `machines:view`,
  `machines:use` and `machines:manage`, and each holds those before it.
- Without the key, a machine has `machines:view` alone.
- Only an apply by the owner, on the computer that holds the machine, gives,
  changes or withdraws a scope. Any other apply does the rest and leaves it as it is.
- The plan says a scope before any other step. The apply gives it last and withdraws it first.
- What is given is kept by Spwn, outside the machine, for one creation and one disk.
  A name never gives anything, and a plan read before a machine was made again is refused.
- A disk is told by a mark in its machine's folder, by the numbers the file system gives the
  folder and the disk, and by the instant the disk was made. A file system can give the numbers
  of a removed disk to the next one, but not that instant.
- `protected: true` follows the same rules. It will keep machines, and never the
  owner, from deleting that machine.
- This version stores both keys. Nothing reads them to allow or refuse an act.

## Consequences

- A copy, a clone or a machine made again starts with `machines:view`.
- Creating a machine from a file gives it nothing. The first apply after that gives its scope.
  A preview read before the machine existed names the scope. The press that read it covers that apply.
- A machine whose disk has no known identity can be given no scope.
- A file system that does not keep when a disk was made gives no scope either.
- What a person writes inside the same disk file is not seen: the file is still the one Spwn made.
- A machine made by an earlier version kept no instant, so its disk is told by the numbers alone.
- Spwn 0.2.0 refuses a whole file that has one of these keys. A file shared between computers
  takes them once Spwn is updated on each.
- Reopen this if a machine needs a right narrower than these three.
