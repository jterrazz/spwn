# ADR-052: Spwn writes a file of yours only when asked

**Status:** Proposed
**Date:** 2027-01-01

## Context

Two records say that no command writes a Machinefile:
[ADR-016](016-an-apply-runs-the-plan-that-was-read-of-the-file-the-machine-follows.md)
and [ADR-024](024-an-update-is-asked-of-each-key-and-never-writes-the-file.md).
So a person who wanted one more plugin had to know the format, the file that
listed it and the machines that follow that file.

The choices were to keep every edit by hand, to rewrite the file from what
Spwn understood of it, or to change only the lines that are asked. A rewrite
loses comments and order.

## Decision

- This record replaces that clause of ADR-016 and of ADR-024. An apply and an update still never write the file.
- `spwn library change` writes one file, only when a person asks it, and only the lines meant. Comments, order and every other line are kept. A line it cannot change with certainty is refused (`library.by-hand`).
- It never commits, pushes or applies. It says which Machinefiles and which machines the change touches, through parents too.
- A list written in a file replaces its parent's. So a file with no list of its own is refused (`library.inherited`), with the two ways: change the parent, or add `--own`, which first copies what the file inherits.
- The changed text is judged before it is written: by the key's owner, and by a plan that runs nothing. A refusal leaves the file byte for byte.
- The write is a swap. The new text is written beside the file with the same rights and owner, then the two trade names, and what comes out is compared with what was read. An edit saved by another program in between is kept, and the change is refused (`library.meanwhile`). `--seen` holds a change to the text a person was shown.
- No link is followed. A source at an address and what ships with Spwn are never written.
- Only the owner on this computer may ask it: no paired computer, no rule, no machine.

## Consequences

- A change in a shared file, such as a pack, reaches every machine that follows it. The plan says so before the write.
- Dropping a plugin uninstalls nothing. `spwn machinefile apply --remove` does.
- Undo is the person's: an editor, or git.
- Settings, managers and checks are still changed by hand.
- Power lost during a write can leave a hidden file beside the Machinefile. Nothing reads it, and nothing removes it.
