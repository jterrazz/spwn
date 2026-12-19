# ADR-024: An update is asked of each key, and never writes the file

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

`spwn machinefile update` moves every plugin a file lists as far as its version range allows, and prints what moved (`rework/cli-target/COMMANDS.md`, `machinefile.update`). The same page says of the whole section: "It is his file: no command writes it" (`COMMANDS.md:674`). The program installed today kept what an upgrade chose in a lock written beside the file; that cannot stand.

The core knows no key by name: each key of a Machinefile is given by a part of the program. What "as far as the range allows" means is that part's word, not the core's. And the map held two bricks for one loop: `core/machine/machinefile`, which plans, applies, compares and follows a file, and `core/machine/provisioning`, an outline that declared `machinefile.update` alone while its README said it never plans or applies.

## Decision

- A key may answer an update: `Key.Update`, the steps that move the items its document lists as far as the document allows. Nil is a key with nothing that moves. The extension API rises to 29.
- `machinefile update` is a call of `core/machine/machinefile`: it asks each owner of the apply part that answers, in the plan's order, and runs the steps as an apply runs a plan, shown with a digest, run only when given it back, a failure stopping its key and what waits on it, admin steps through the one port of root.
- An update writes neither the owner's file nor the record of what was applied: what it moved is said in its answer.
- `core/machine/provisioning` is removed; the legacy paths the migration map gave it go to `core/machine/machinefile`.

## Consequences

- No file of the owner is ever rewritten, so his comments, order and spacing hold whatever an update does; a story proves it on the old program's tree.
- Until a key gives `Key.Update`, an update moves nothing on a real machine: the plugins key must read a version range first.
- What moved is not kept anywhere yet: a later apply reads the file as it is, and a range the file widens is moved again by the next update.
