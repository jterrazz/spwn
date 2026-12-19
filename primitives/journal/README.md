# journal

What happened, one line per act, kept and read back by time and by subject.

## Owns

- The [line format](contract/journal.ts), time filters and retention limits.
- [Recording and reading](internal/application/journal.ts) on a shelf with a clock
  supplied at [composition](composition.ts).

## Never

- Uses arbitrary command arguments as metadata.
- Records a target machine id in the current line format.
- Treats external manager output as safe to display without screening it.

## What does a line tell me?

| Field                   | Meaning                                                |
| ----------------------- | ------------------------------------------------------ |
| `at`, `call`, `outcome` | When the act happened, which call ran and how it ended |
| `failure`               | A failure code when available                          |
| `actor`, `rule`, `took` | Additional context when recorded                       |
| `output`                | Optional screened and bounded manager output           |

`spwn journal show --since 2h` limits the read to recent acts.
The journal retains at most 10,000 acts and drops entries older than 30 days.
Output follows its entry. Check [screening](specs/journal/screened/),
[bounds](specs/journal/bounded/) and [outcomes](specs/journal/outcomes/) together.
