# ADR-057: A machine manages only the machines it made

**Status:** Proposed
**Date:** 2027-01-01

## Context

`machines:manage` was kept and shown ([ADR-051](051-the-owner-gives-a-machine-its-scopes.md)), but no
machine could create, change or delete another. An agent in a machine needs small machines of
its own, for a test or a build, without the owner at the Mac for each one. It must never reach the
machines of the owner, nor give a machine more than it has.

## Decision

- The record of a machine keeps who made it: the creation of its maker and the name it had then. Both
  never change. `machines list` and `show` say it as `maker`, and say `gone` once no machine
  of that creation is there.
- A machine may start, stop, restart and delete only a machine whose record names its own
  creation. Never itself, the machine that made it, one of the owner, one made by a machine it
  made, or a protected one. A start and a stop need `machines:use`, the rest `machines:manage`.
- When the maker is deleted, what it made stays. Only the owner can delete it then: a machine made
  again under the name of the maker is another creation. A rename of the maker changes nothing.
- A create takes an image this Mac holds, or a Machinefile by its name in the Library. Its image and
  its size are used, and nothing else of it. The answer lists the other keys in `waits`:
  they wait for the owner, scopes, protection, sign-ins and secrets among them.
- A machine gives no path of the Mac, no mount and no bridged network, and fetches no image.
- A machine gives none more processors or memory than this Mac has. This is what is possible, and
  no quota. The owner's own calls are not held to it. A disk keeps the rule of free room it had.
- A machine deletes by a mark, never by a name: it reads `seen` in the plan, then gives it back with
  `--yes`. The mark stands for the creation and the name. The disk is proved apart, as for the owner,
  and any doubt leaves the machine to the owner.
- What a machine made is never cleared by `machines cleanup` with no name, nor by the nightly rule.
- A create that has begun ends whole when its maker loses its scope, is renamed or is given a secret.
  When the connection of the maker ends, the create is cancelled and its guest and its record
  are removed. One that still waits its turn is judged again first.

## Consequences

- A machine that is deleted leaves its children on the Mac until the owner removes them.
- Nothing stops a machine from making many: the disk and the memory of the Mac do.
- A machine with `machines:use` alone made nothing, so it starts and stops nothing unless it held
  `machines:manage` before. Reopen this if it must start the machines of the owner.
- The gate reads a scope and a protection in one place. These rules stay as they are wherever the
  owner writes them.
- Changing a machine and applying a Machinefile from a machine stay closed. So does everything a machine could ask of
  another Mac.
