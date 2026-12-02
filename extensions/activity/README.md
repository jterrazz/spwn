# activity

See how hard a machine works, now and over the last hours.

It is the third extension, and the one that asks the most of the API: it does its work on the clock of the core, has the core keep what it measured, and says a line in the menu bar. The first two are concepts it forced into `core/extension`, `Job` and `History`; the line is the `Brief` of its page.

```sh
.artifacts/go/spwn engine beat dev               # the core tells every job the time; this one reads the machine when a sample is due
.artifacts/go/spwn activity show dev --span 1h   # how busy it is, its memory and its disk over the span, with the samples
.artifacts/go/spwn overview brief dev            # its line of the menu bar, among the others
```

## Read it in five minutes

1. `extension.go`: the declaration: a grant, a call, a page of blocks that says a line, a check, a job, a history, a section of the configuration; no kind and no key.
2. `contract/activity.go`: the call and its documents, the spans, the history and how many samples it keeps, the configuration.
3. `internal/domain/work.go`: the rules, pure: what a kernel prints of its load, its processors, its memory and its disk, read or refused; how busy a machine is; when a sample is due; what a span holds; the summary; three samples read in a row over the limit.
4. `internal/application/work.go`: the job, the reading, the check, the line of the page. The time is the one the job is told, the history is the one the handle keeps, and a reading reads the history alone, so a page never waits on a far machine.
5. `internal/application/gateway/meter.go`: what reads a machine, whatever its system; `__legacy__/go/extensions/activity/specs/gatewaytest/` is the suite every adapter passes.
6. `internal/infrastructure/kernel/` and `__legacy__/go/extensions/activity/specs/fake/`: the programs of each system asked through the handle, the system told by `uname -s` (`nproc`, `cat` of `/proc`, `df -Pk /` on Linux; `sysctl -n`, `ioreg`, `netstat -ib`, `df -Pk /System/Volumes/Data` on a Mac), and the adapter of proofs.
7. `page/activity.go`, `__legacy__/go/extensions/activity/specs/activity_test.go`: the presenter of the page, in the shape the desktop's Activity page draws, and every declared outcome, on a clock held in memory and machines on the fake systems of `__legacy__/go/specs/systems`.

`extension.yaml`, `skill/SKILL.md` and `display/contract.ts` are generated from the value by `make skeleton-generate`.

## Owns

- The reading of a machine at work (how busy, its memory, its disk), the rule of when a sample is due, and the judgement of a machine that is overloaded.
- The call `activity.show`, and every error code that starts with `activity.`.
- The page `activity` and the line it says, the check `overloaded`, the job `sample`, the history `samples`.
- The contract `Meter` and its adapters: how a system says what it does.

## Never

- Reading the time: the core tells the job when it runs, so the same job is proved on a clock held in memory; a span counts back from the newest sample.
- A zero for what was not read: a machine that does not answer leaves a gap that says why, the page reads it as words, and a gap breaks a streak of the check.
- A file of its own for what it measured: the core keeps the history and bounds it.
- A timer of its own: the core beats, and the configuration says how far apart two samples are.
- A command run by itself: the meter asks the machine through the handle.
- The log of what happened in the product: `journal`, a primitive.

## What is a seed here

- One machine a page: the page of every machine at once, with the scope the desktop picks, waits for the fan-out of a call over the fleet in the core (S3-14a).
- What the disk wrote and the network received each second is the move between two samples, so the first sample of a span has none.
- The busiest processes are not read: their table holds no row.
- The span is the call's to answer; the page is read on its first span until a page read carries what was picked.
- The history of a machine that is deleted stays in the project; the core will forget it with the machine.
- The line of the page is words alone; a drawing in the menu bar waits for that face to be written.
