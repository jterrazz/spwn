# activity

See how hard a machine works, now and over the last hours.

## Owns

- The [sampling job and history](extension.ts) for each machine.
- The [meter](internal/application/gateway/meter.ts) and the
  [samples](internal/application/samples.ts) used to show load, memory, disk and rates.
- The [page](internal/infrastructure/page/activity.ts) drawn from those readings.

## Never

- Treats a missing counter as a measurement of zero.
- Subtracts two readings without checking that the pair can yield a rate.

## Which interval does the page show?

The [call](contract/activity.ts) accepts `6m`, `1h` and `24h`.
The [job](internal/application/work.ts) receives its time from the engine and
samples through the machine handle. Overlapping requests for one machine
share a single meter read and history write. The page reads that bounded
history alone.

One sample is [one program](internal/infrastructure/kernel/meter.ts) on the machine: a
[script](internal/domain/asking.ts) asks for every figure, and marks cut its answer into parts. A part
that fails leaves the others, and the sample says which in `unread`.

A machine that is [stopped](internal/application/work.ts) has no figure of now: the answer says `stopped`
and leaves out `now`, `memory`, `disk`, the rates of the moment and `overloaded`.
Its samples stay, each with its time. A machine whose state could not be read
answers as one that runs.

It measures back from the newest sample. Check its time before treating it as
current. The [history](contract/activity.ts) holds 1,440 samples. The default
interval is 60 seconds. A slower or missed sample changes the time covered.
The [scheduled job](extension.ts) declares a 20-second limit. Its
[beat](../../../core/engine/engine/internal/application/beats.ts) cancels
the request there. A failed meter read can leave a gap with a reason if saving
that sample succeeds.

### When is a machine overloaded?

An [unreadable history](internal/application/work.ts) can itself raise a finding.
It is different from an overload. [Busy](internal/domain/reading.ts) is load divided by processor count, expressed
as a percentage. It can exceed 100%. New readings include the logical
processor count in `samples[].cores`. The latest readable sample supplies
`activity.show` with `cores` too. Older samples can lack it. The percentages
already account for that count. Dividing again understates load.

The [overload check](internal/domain/history.ts)
requires three consecutive samples strictly above the configured threshold
(90% by default). A gap breaks that run. `activity.show` answers the same
verdict in `overloaded` and the threshold in `limit`, whatever the span.
Without three samples read in a row at the end, it leaves `overloaded` out:
nobody knows, and that is no `false`. Read
[history specs](specs/activity/history/) for retention and
[count specs](specs/activity/counts/) for gaps in the series.

### What overloads it?

`activity.cause` answers when someone asks or watches it, never on its own. It reads the
machine only when its verdict is overloaded, once per sample, and keeps
nothing in the history. It names [one to three programs](internal/domain/programs.ts)
when they use at least half of what the machine is busy with. Otherwise it
names none and says why: what overloaded it seems over, its work waits, many
short programs, one with no name to say, or Spwn could not tell. It reads
three seconds of a Linux machine and `ps`'s last minute of a Mac, and says
which in `over`.

A name is an app's or an executable's, cut at 40 letters. [The machine itself](internal/domain/reducing.ts)
reduces each process to a share and that name, so no path or argument leaves
it. A Mac cuts an executable's name at 16 bytes. Programs of other accounts
are named too, on Linux by the first word of the kernel's name for them. A
machine that is stopped or cannot be read is `not-known`, with why. The call stays on this Mac: a paired device cannot ask it.

The first sample of a span has no rate. [Disk writes and network receipts](internal/application/samples.ts)
need consecutive readings with both counters. A missing or decreasing counter
can leave a rate blank. The [fleet page](internal/infrastructure/page/activity.ts)
keeps the selected span even with no machines. Its headline can show the first
machine's figures. It lists no process. The menu summary
is a line of text. A normal reset clears samples. Deletion cleanup can fail,
leaving history for the old machine creation.
