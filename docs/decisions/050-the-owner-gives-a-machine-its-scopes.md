# ADR-050: The owner gives a machine its scopes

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
  A name never gives anything.
- `protected: true` follows the same rules. It will keep machines, and never the
  owner, from deleting that machine.
- This version stores both keys. Nothing reads them to allow or refuse an act.

## Consequences

- A copy, a clone or a machine made again starts with `machines:view`.
- A new machine gets its scope from a second apply, because the plan read before
  it existed could not name it.
- A machine whose disk has no known identity can be given no scope.
- A disk put back by hand under the same identity cannot be told from the original.
- Reopen this if a machine needs a right narrower than these three.
