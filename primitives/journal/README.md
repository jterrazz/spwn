# journal

What happened, one line per act, kept and read back by time and by subject.

In this build, the journal can miss acts when recording fails. Pruning aims to keep 10,000 acts and 30 days of history. Screened output can still contain private text.

## Owns

- The [line format](contract/journal.ts), time filters and pruning targets.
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

A missing line does not prove that nothing ran. The
[engine can return an answer even if recording fails](../../app/engine/README.md#which-actions-reach-the-journal).

## How long does it stay?

A [normal reset](../../core/engine/memory/README.md#what-does-reset-erase) keeps the journal.
A fresh start clears previous entries. **10,000 acts and 30 days are pruning targets.** A journal instance tries to prune on its first append and every
256 appends thereafter. Older or additional lines can remain between passes.
Reads never prune. `spwn journal show --since 2h` filters the reply only.

## Who can read the output?

Treat the journal as private. [Screening](specs/journal/screened/) can miss
private text in manager output, including file names and echoed input.
The local account can read it. The [protocol](contract/journal.ts) also
allows an authorized peer to read `journal.show`, including that output.
The [shipped app](../../core/engine/link/README.md) does not open that transport.

[Capture](../../core/kernel/confirmation/context.ts) limits manager text to
16,384 UTF-16 code units per act. An unsafe or unreadable transcript can be
withheld at write time. The [6 MiB reply budget](specs/journal/bounded/)
reserves space for matching acts and damaged keys, then includes whole outputs
starting with the newest. An omission notice for older output does **not**
delete it from storage. If even the metadata will not fit, narrow `--since`.
See [outcome cases](specs/journal/outcomes/) for how failures appear.
