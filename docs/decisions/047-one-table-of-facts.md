# ADR-047: What Spwn last read is kept in one table

**Status:** Proposed
**Date:** 2026-12-25

## Context

The window, the menu bar, the notices and the command line all ask the
engine the same questions: which machines run, which ports are open, what
needs you. Each asks on a timer of its own, and each question is read
again from the start. With two machines running, one reading of the needs
takes about three seconds of commands inside them. What you see is still
late after an act, because nobody tells the timers that something changed.

The choices were to keep the timers and make each read cheaper, to give
each part of the program its own cache, or to keep the answers in one place.

## Decision

The engine keeps the last answer of a read in one table, the brick
[facts](../../packages/core/engine/facts/README.md). A **fact** is one read and its
input. The declaration of the read says which acts may change its answer
and how old an answer may be when somebody looks at it. It is said there
and nowhere else.

- Nothing is read for nobody. A fact is read when somebody asks, or
  because somebody watches it. Ten people looking cost one read.
- An act never writes an answer. When it begins and when it ends, even
  if it failed, it says what may have changed. Only a read finds the answer.
- A read that an act crosses is made once more. If it is crossed again, its
  answer is shown and marked stale.
- `facts.watch` tells a reader each fact whose words changed, on the
  socket every other call uses. A slow reader gets the last state of each
  fact, never a queue of the steps.
- An ordinary call is handed a kept answer only when it is less than two
  seconds old. You can also change things outside Spwn, and a list you ask
  for must be right.
- A watch of the machines that opens looks once at the files of the guests.
  What changed while nobody watched is read at once. What those files do not
  say, such as the space a disk takes, waits for the whole list, each minute.
- A read that names a machine finds it in the last list while the files of
  its guest are unchanged, so what Spwn keeps of it costs no program.
- The engine reads some things for itself, such as the checks behind your
  needs. Those answers live in the same table, under the same rules.
- A need is judged from the last answer of its check, for twelve minutes by
  the clock on the wall, or longer if its check says so. After that the
  list waits for a new read. If that read fails, the need says it was not
  checked, and since when.
- A list of needs carries the date of the oldest answer it stands on.
- Reads that begin within a tenth of a second share one look at the
  machines. An act drops that look.
- An answer belongs to a machine, not to its name. Delete `dev` and make it
  again, and nothing read of the first `dev` is ever told of the second.
- A read that saves what it found, such as `checks.run`, says it ended as an
  act does. So does work the engine starts by itself, such as a machine it
  keeps running, a rule at night or an update of what a machine follows.
- An image fetched for a long time says so once it is on its way, and again
  when it is there.

The machines, the ports and the needs were the first three facts. The
images, the Library, the settings, a disk, the file a machine follows and
the hypervisor came next. A plan of a Machinefile stays out: it is made
for the one press that applies it, so an old one must never be handed on.

The operations are not a fact. The engine holds them in memory, and
`operations.watch` tells each of their steps, which an answer kept between
two acts would miss. The journal is not one either: it is read in pages.

This forbids:

- a second cache of these answers in another part of the engine
- a kept answer handed to another device, whose rights differ from yours
- a kept answer for any call that names a secret
- trusting a file watcher alone: it can only make a fact be read again

## Consequences

- An act asked from the command line reaches an open watch as soon as
  the one read it calls for has ended.
- Declaring `after` too narrowly shows an old answer until its age brings
  it back. Whoever adds an act has to look at the reads it may change.
- A fact on show costs up to two reads for each act: one as it begins, one as it ends.
- A need you just repaired can be said once more, because its check is read
  again behind the list. The next list is right.
- A check that fails keeps its last word that long too, so one
  failure changes nothing on screen.
- An act on one machine makes the facts of every machine stale, since it
  may name that machine by its name or by its ID.
- The window follows every read that declares `fresh` here, while a page
  shows it. Any other read is asked when a page shows it.
- A read that fails while a page shows it is tried again when an answer would
  be, and after five minutes at most. Press **Try again** to have it read at once.
- A watch names a fact by its call and input, so changing either is a
  change of what the engine promises its readers.
- If most reads turn out to be asked by one reader each, the table is not
  worth its lines and should go.
