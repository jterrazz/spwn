# ADR-052: An act a machine asks is written as its own

**Status:** Proposed
**Date:** 2027-01-01

## Context

A machine will be able to ask Spwn to act on other machines. The Journal writes
every act as the owner's, the upkeep's or a repair's. An owner who reads it must
see which machine did what, even once that machine has another name or is gone.
A machine can also ask thousands of times, and must not hide what its owner did.

## Decision

- A line asked by a machine holds its creation and the name it had at that moment.
  Both come from the gate. Nothing the machine sends can change them.
- The Journal reads who asks from the context of the call. A call inside another
  one, and an operation that outlives its request, keep the same machine.
- A call the gate refuses is kept, with the scope that was missing. The same call
  refused for the same reason is one line a day for each machine, and it counts.
- Lines of machines are in a store of their own, `journal.machines`, with their own
  limits. The store of the owner's lines and its limits do not change.
- Such a line holds no output, and no word of the machine but a short, screened target.
  A target or a name that cannot be read is left out, and the line is kept.
- Every place that shows the line says `machine` before the name, so a machine named
  `you` or `upkeep` reads as a machine.
- Short lists, as on Home, choose the owner's lines first and bound those of machines
  beside them. What a machine was refused is on the Journal page alone.
- The memory takes ledger entry 0.25. Its step rewrites no row.

## Consequences

- A full store of machine lines pushes out lines of machines, never one of the owner.
- When a reply has no room for everything, each act of the owner stays. His oldest
  outputs are left out with a notice, and then the oldest lines of machines.
- The line of a rename asked by a machine names the machine it changed, not both names.
- A command or a session a machine opens in another one leaves a line only when it is
  refused, as it leaves none when the owner opens it.
- Two linked Macs on builds before and after this one do not read each other's Journal
  until both are updated. Their link and its other channels stay open.
- An earlier build refuses this memory, as after every change of its shape.
- Reopen this if an owner needs the output of an act that a machine asked.
