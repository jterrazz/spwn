# facts

What Spwn last read, kept while it is worth showing, and told to whoever looks when it changes.

## Owns

- The [table](internal/application/facts.ts): the last answer of each read
  that declares [how long it is worth showing](../../kernel/call/declaration.ts).
- The [reads of the engine's own](contract/lasting.ts), such as the checks
  behind your needs, kept by the same rules.
- [`facts.watch`](contract/facts.ts), which tells a reader each fact that changes.

## Never

- Reads for nobody. An answer nobody looks at grows old where it is.
- Takes an answer from an act. An act only says what it may have changed.
- Hands a kept answer to another device, or keeps a call that names a secret.

## When is an answer read again?

A **fact** is one read and its input, such as `ports.list` of `dev`. The
read declares `fresh`: `after` names the acts that may change its answer,
and `most` is the oldest answer, in seconds, someone looking may see.

| What happens                           | What the table does                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| You ask, and the answer is young       | It hands the kept answer. Young is two seconds at most, or `most` when that is less.    |
| You ask, and it is not                 | It reads once and answers everyone who asked by then, even with a failure.              |
| An act named in `after` begins or ends | The answer is stale, even if the act failed. It is read again at once if it is watched. |
| An act settles a part of an answer     | That part alone is read again, for its machine, before the act answers.                 |
| Such an act is still running           | Your call reads for itself, so an act sees what it just did. The next read is told.     |
| An act crosses a read under way        | The read is made once more. Crossed again, its answer is shown and marked stale.        |
| An act on the machines ends            | It answers once each watch was handed the list it left, two seconds later at most.      |
| Someone watches past `most`            | It is read again. A clock that went backwards counts as too old.                        |
| A read fails                           | Its failure is told once, and read again after `most`, or five minutes if watched.      |
| The engine ends                        | Each read under way is cancelled, and none begins after.                                |

A read that takes ten seconds to fail is no longer young when it fails. Ask
again, before or after it failed, and it is read again: you are never told how
a read begun more than two seconds before your question failed.

The two seconds are there for what you do outside Spwn. Stop a guest by
hand, list your machines again, and the list is right.

A machine can be named by its name or its ID, so an act on one machine
makes the facts of every machine stale.
A machine deleted and made again under its name is another machine. The engine
checks which one a read names before it hands or tells an answer, and forgets
the answers of the first.

The engine reads each check behind your needs once for each machine and
hands out [its last word](internal/application/lasting.ts), even while a newer
one is on its way. That word holds for twelve minutes at least, or three times
as long as its check says an answer is worth. Past that, whoever asks waits for
the new read, 25 seconds at most. If it fails, they are told why and since when
nothing was read. The [specs](specs/facts/bounded/bounded.test.ts) show three
days with no question, a night asleep and a check that always fails.

A check cut because its machine is slow says that it could not be read, and
the next beat asks it again, once.

A machine that Spwn is starting or stopping is not checked. What a check said
before still stands, and it is read again once the machine is up.

Reads that begin within a tenth of a second share
[one look](internal/application/look.ts) at the machines. An act drops it.
A read that saves what it found, such as `checks.run`, says it ended, so the
answers that name it are read again. Work the engine starts by itself says
[the acts it does](../../kernel/confirmation/doing.ts) in the same way.

## What does a watch tell?

Name each fact with `want`, with the revision you already hold, and the
`epoch` it came from. The first message has what you lack at once. If the
engine started again since, or never told the revision you hold, `whole`
is true and you drop what you held. A fact an act may have changed comes
marked `stale`, then again as soon as it is read. After that you get at most ten messages a second, each with only the facts
whose words changed. A new date in `at` alone changes nothing. An hour
there, such as the one your upkeep runs at, is a change. A call answered
while an act runs may have said other words, so the read after it is told
once even if its words are the same. `gone` names a
fact whose thing was removed.

If you read slowly, you get what each fact is by then, once, never the
steps between. The [watch specs](specs/facts/watch/watch.test.ts) show
each case.

## What is not here yet?

Only `machines.list` follows files: while somebody watches it, the engine
[looks at them](../../machine/machine/README.md) every two seconds and
reads the list again when one changed. A watch that opens looks once as
well, so it never waits for the age of the list to show a guest you stopped
meanwhile. The files say which guests exist, their names and whether they
run. The space a disk takes, and a guest whose files cannot be read, are seen
by the whole list alone, once a minute. A single fact has no size limit of its own. See
[the decision](../../../../docs/decisions/047-one-table-of-facts.md).
