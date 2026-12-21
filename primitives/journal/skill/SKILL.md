---
name: journal
description: What happened, one line per act, kept and read back by time and by subject.
---

# journal

What happened, one line per act, kept and read back by time and by subject.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## journal show

Print what the program did, one line per act, the oldest first.

```sh
spwn-next journal show --since 2h
```

Usage: `spwn-next journal show [--since <since>] [--json]`

- `--since`: only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d

When it fails:

- `journal.bad-since` (refused, exit 2): how far back is not a number followed by m, h or d. Repair: give --since a duration such as 30m, 2h or 7d.
- `journal.unread` (failed, exit 1): the journal could not be read from the memory of the program. Repair: read the cause above, then ask again once Spwn is open.

## journal kept

Say how long the journal keeps a line: how many lines, and how many days.

```sh
spwn-next call journal.kept
```

Usage: `spwn-next journal kept [--json]`
