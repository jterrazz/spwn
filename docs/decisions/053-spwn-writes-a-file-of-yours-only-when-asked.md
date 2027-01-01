# ADR-053: Spwn writes a file of yours only when asked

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
- What a file inherits is never guessed. When a parent cannot be read, or two parents disagree, a list or a size this file does not write is refused, and the parent is named.
- A change of parent is asked alone. It is refused when `spwn` or `protected` would no longer say the same, in both directions. When only the old parent cannot be read, the change goes ahead, and the plan says that the rights before it are unknown. A new parent that cannot be read is refused.
- The changed text is judged before it is written: by the key's owner, and by a plan that runs nothing. A file that already holds a fault is repaired first, since that fault could hide a new one. One change is an exception: a drop that removes one of several faults is written, and the plan says which fault stays. A refusal leaves the file byte for byte.
- A file, a source or a machine that cannot be read is named beside the change, never counted as untouched.
- The write is a swap. The new text is written beside the file, then the two trade names, and what comes out is compared with what was read.
- The new file first takes all the old one carries: rights, owner, group, access list, flags and extended attributes, so Finder tags too. When one cannot be kept, or the file is locked or read only, the change is refused.
- An edit saved by another program in between is kept. The change is then made again over that text, three times at most, and refused after that (`library.meanwhile`). With `--seen`, it is refused at the first, because a person was shown another text. Rights, flags, an access list or an attribute changed in between are kept the same way: the change is made again over them.
- `spwn library new --text` writes a given text as a new file, never over another. Its plan shows the whole text and what it comes to, and `--seen` holds the write to that plan.
- No link is followed. A source at an address and what ships with Spwn are never written.
- Only the owner on this computer may ask it: no paired computer, no rule, no machine.

## Consequences

- A change in a shared file, such as a pack, reaches every machine that follows it. The plan says so before the write.
- Dropping a plugin uninstalls nothing. `spwn machinefile apply --remove` does.
- Undo is the person's: an editor, or git.
- Settings, managers and checks are still changed by hand.
- A change cut short leaves the old text or the new one, whole. Spwn says that it was interrupted, not which of the two is there.
- It can also leave a hidden file `.spwn-<id>` beside the Machinefile. Nothing reads it. The next change in that folder removes it once it is an hour old, and only when it holds the text Spwn wrote. A text of the person is never removed.
- An engine killed right after the trade leaves the new text at the name, and the text before it in that hidden file. Spwn never removes that one and the Library does not list it. The person reads it, then deletes it.
- When another save or the disk cuts a change so that two texts are left, the second one is kept beside the file as `<name>.yaml.kept-<id>.txt`. The refusal says what each of the two holds. The Library lists the second as a fault until the person deletes it.
- A disk that cannot trade two names, such as one in the exFAT format, takes no change. The person edits the file there.
- The date a file was made is not kept.
