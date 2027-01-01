# journal

What happened, one line per act, kept and read back by time and by subject.

In this build, the journal can miss acts when recording fails. Pruning aims to keep 10,000 acts and 30 days of history. Screened output can still contain private text.

## Owns

- The [line format](contract/journal.ts), time filters and pruning targets.
- [Recording and reading](internal/application/journal.ts) on a shelf with a clock
  supplied at [composition](composition.ts).

## Never

- Chooses which calls count as acts. The engine supplies them.
  The CLI does not append to a separate journal.
- Copies raw arguments, failure subjects or underlying errors into metadata.
- Treats external manager output as safe to display without screening it.

## What does a line tell me?

| Field                   | Meaning                                                   |
| ----------------------- | --------------------------------------------------------- |
| `at`, `call`, `outcome` | When the act happened, which call ran and how it ended    |
| `failure`, `sentence`   | Failure code and declared reason when available           |
| `target`                | Resolved machine name when available                      |
| `actor`, `rule`, `took` | Additional context when recorded                          |
| `output`                | Screened, bounded manager output or a failed script's end |

Time is the end of the act in UTC. The journal stores the declared call
name, outcome and any failure code. It refuses metadata that matches a
secret pattern. A request still awaiting confirmation gets no row.

New engine lines can name `you`, `upkeep` or `need-fix`. Elapsed
milliseconds are decimal text in storage and an integer on the wire.
Rule entries use a closed list of IDs and omit manager output. Older
lines can lack these fields, `target` and `sentence`. Only a single machine
named by the act can supply a target. Lookups during a fleet scan, such
as the checks for `needs.fix`, supply none. Guest actions can record the
display name at the time of the act, even when selected by id. Names
can be reused. The sentence comes from the failure declaration. The
journal screens both fields before storage and again on read. It checks for credentials even
when spaces split a header or query key. It omits unsafe fields and
keeps the act. Avoid putting private text in machine names.

A missing line does not prove that nothing ran. The
[engine can return an answer even if recording fails](../../../apps/engine/README.md#which-actions-reach-the-journal).

## What does a line of a machine say?

An act a machine asks is that machine's, never its owner's. The line holds
the machine's exact creation and the name it had then, both read by the
[gate](../../core/engine/engine/contract/scoped.ts) and never taken from what
the machine sent. A rename, a delete or a new machine of the same name
changes no past line.

| Field                 | Meaning                                               |
| --------------------- | ----------------------------------------------------- |
| `actor`               | `machine`                                             |
| `machine`, `creation` | The name it had then, and the one machine it was      |
| `says`                | The line in plain words, as `machine dev started lab` |
| `needs`               | The scope it lacked, when that is why                 |
| `times`, `first`      | How many refusals the line counts, since which one    |

A call it was refused is kept too, a read as well. The same call refused for
the same reason is one line a day for each machine, which counts. Its `at` is
the last refusal. `target` is the only part of its input a line can hold,
short and screened. One nobody can read is left out, and the line is kept.
A copy between two other machines names both, as `box to lab`, and one that had begun when it was
cut or refused has a line of its own. `exec` and `ssh` read the same there, as a session opened. No line of a machine holds manager output or `part`.

## How long does it stay?

A [normal reset](../../core/engine/memory/README.md#what-does-reset-erase) keeps the journal.
A fresh reset clears previous entries. There is no import from another
channel. The engine writes to `journal.lines`. Entries at the same
instant get distinct six-digit ranks. If all ranks are taken, recording
fails. Output stays with its act until that row is removed.

Lines of machines are in a store of their own, `journal.machines`. It keeps
2,000 acts and 1,000 lines of refusals for 30 days, so a machine can push out
the lines of other machines and never one of yours.

**10,000 acts and 30 days are pruning targets.** The journal tries
to prune after its first insertion and at intervals of 256 append
attempts. An insertion can fail before the pass, and pruning can fail
after writing the line. Older or additional entries can remain.
`journal.kept` reports the targets.

Reads never prune. `spwn journal show --since 2h` filters the reply
only. Use 1 to 999999 without a leading zero and append `m`, `h` or
`d`. Matching rows come back oldest first.

## Who can read the output?

Treat the journal as private. [Screening](specs/journal/screened/) can miss
private text in manager output, including file names and echoed input.
The local account can read it. The [protocol](contract/journal.ts) also
allows an authorized peer to read `journal.show`, including that output.
The names of secrets are [hidden from it](../../core/kernel/secret/hidden.ts).
The [shipped app](../../core/engine/link/README.md) does not open that transport.

### What gets screened?

[Package-manager steps](../../core/machine/plugin/internal/application/running.ts)
can contribute text even on failure. Before truncation the
[screen](../../core/kernel/secret/screen.ts) checks each stream. It also
makes a copy without terminal sequences, normalizes line breaks,
applies Unicode NFKC, turns tabs and space separators into ordinary
spaces and removes format characters.

If the copy differs, a hit in either view or a credential pattern
split by spaces withholds that stream. If the copy is identical,
ordinary pattern replacement applies. Clean text keeps its original
characters. [Capture](../../core/kernel/confirmation/context.ts)
joins stdout then stderr, skipping empty streams. The limit per act
is 16,384 UTF-16 code units including the ellipsis on truncation.
Once full, capture ignores later output.

[Storage](internal/application/journal.ts) screens the combined
transcript again and escapes controls and selected Unicode characters.
If the serialized row still looks sensitive or the reader cannot
recover the fields exactly, even for a lone surrogate, the writer
substitutes a withholding notice for the output.

### What gets displayed?

The [CLI](../../../apps/cli/presentation/presenter/journal.ts) escapes controls
and marks output lines with `|`. JSON carries the screened text as data.
Treat either form as untrusted.

The [6 MiB reply budget](specs/journal/bounded/) sits below the
engine socket's 8 MiB limit. It
reserves space for matching acts and damaged keys, then includes whole outputs
starting with the newest. At the first one that will not fit, the
reader stops adding output. An omission notice in the reply does
**not** delete text from storage. If even the summaries and damaged
keys will not fit, the read fails. Narrow `--since`. Lines of machines take the
room left after your acts, the newest first, and before the output of yours.
See [outcome cases](specs/journal/outcomes/) for how failures appear.
