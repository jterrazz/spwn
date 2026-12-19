# ADR-041: A watched refresh applies a pending setting

**Status:** Accepted
**Date:** 2026-12-16

The owner accepted this decision on 2026-12-19.

> Accepter — sans remarque

## Context

A stopped machine can miss an inherited choice. Its next read must show what remains to apply. A kernel call marked `reads` promises that no machine changes. A level must never run unattended.

## Decision

Keep `settings.levels` and `settings.show` read-only. Report a missed change as `pending`. Use `settings.refresh`, marked `acts`, for the next watched read that applies a pending choice. The face shows the command and the result. The answering engine reaches only its own machines. A level cannot authorize an admin step.

## Consequences

Inspection can run unattended. The face must request the watched refresh explicitly. A machine that is never refreshed may remain behind. Removing a level still requires confirmation. Public choices and the last inherited value per creation survive reset. The new store starts empty on upgrade.

## Recovery after an interrupted write

Before running a machine effect that changes inheritance, keep the previous and requested public values and their ownership in a per-creation intent row. Write the new inheritance marker after the machine write, then remove the intent. If either final write fails, inspection shows the unfinished row as pending. The next watched refresh finishes the marker from the machine’s kept value before applying any newer choice. A match with the requested value takes the requested ownership, even for an explicit equal override. A match only with the previous value keeps the previous ownership. Any other value is a local choice.

The link checks the caller’s watch requirement before sending. The frame carries no confirmation, so removal must be confirmed at the answering engine. A caller’s yes cannot authorize the other Mac.

## Reviewing a removal

A shared removal or a local return to inheritance asks for the digest of the plan and an explicit yes. The caller echoes the digest with `--seen`. The answering engine recomputes it before writing. A missing or different digest shows the current question. Each question is independent of other callers. The digest covers the setting, scope, shared choices, machine identities, ownership and values inspected for the decision. An unknown inspection is named separately and cannot run a machine effect. A change from unknown to known requires another review.

The same comparison decides a local return to inheritance with the file and shared choices held fixed. The question names the inherited value. An equal value transfers ownership without running an effect. A different value runs the shown fallback.
