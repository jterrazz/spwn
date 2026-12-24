# ADR-029: Nothing of the old program is read, kept or updated before a real V1

**Status:** Proposed
**Date:** 2026-12-02
**Amends:** [ADR-013](./013-the-engine-is-the-one-updater-of-spwn-and-a-swap-answers-or-rolls-back.md)

**Status note (2026-12-24):** replaced in part. The memory does move from one release to the next, with a copy made first. See [ADR-030](030-the-memory-is-brought-forward-once-per-release-by-a-ledger-in-the-brick.md) and [the memory](../../core/engine/memory/README.md). The engine no longer looks for the old program.

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The program was built to live beside the one installed on the owner's two Macs until the swap: an adapter read that program's machines, the core refused to act on them, the desktop carried a bridge to its engine, the memory kept a chain of migrations with a copy before each step, and the engine was the program's updater, with a trial of each new build and one build before kept beside the app (ADR-013). The owner then ruled that no older version or state is supported before a real V1, since only he and his two Macs use Spwn, and that his Macs run development builds until the program is stable (plan amendments 70 to 72).

## Decision

- The old program is no concept of this one: no adapter reads its machines, no refusal names a machine it runs, no bridge reaches its engine, and no file outside the oracle's tree and the drafts names it, a rule of `specs/architecture` holding the list of files still owed to a lot.
- The memory has one shape, carried by a stamp; a memory of another stamp is refused before anything is written, naming the fresh start. No chain of migrations and no copy before a step exist before V1.
- `engine.upgrade`, its trial and the build before kept beside the app leave the program until V1, and return with the memory's chain as one design. The uninstall and the install script of ADR-013 stay.
- One residue stands until both Macs are switched: the engine refuses to open while the old program's state or command stands in the home, saying to remove it first.
- The swap removes everything the old program left, after an inventory the owner sees, and starts this program fresh; it is a script of the programme, not code of this tree.

## Consequences

- No code of this tree can misread the old program's memory or act on its machines, since none reads them.
- A change of the memory's shape before V1 changes the stamp, and the lot that makes it says the owner's memory starts fresh.
- The owner's secrets are typed again and his Macs paired again at the swap.
- Should a stable release come before V1, the update returns with the memory's chain.
