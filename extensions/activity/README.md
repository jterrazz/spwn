# activity

See how hard a machine works, now and over the last hours.

It is the third extension, and the one that asks the most of the API: it does its work on the clock of the core, has the core keep what it measured, and says a line in the menu bar. The first two are concepts it forced into `core/extension`, `Job` and `History`; the line is the `Brief` of its page.

```sh
.artifacts/go/spwn engine beat dev          # the core tells every job the time; this one samples when a sample is due
.artifacts/go/spwn activity show dev        # the last sample, the peak, the mean, and the samples kept
.artifacts/go/spwn overview brief dev       # its line of the menu bar, among the others
```

## Read it in five minutes

1. `extension.go`: the declaration: a grant, a call, a page that is code and says a line, a check, a job, a history, a section of the configuration; no kind and no key.
2. `contract/activity.go`: the call and its documents, the history and how many samples it keeps, the configuration.
3. `internal/domain/work.go`: the rules, pure: how busy a machine is from what it prints, when a sample is due, the summary, three samples in a row over the limit.
4. `internal/application/work.go`: the job, the reading, the check, the line of the page. The time is the one the job is told, and the history is the one the handle keeps.
5. `internal/application/gateway/meter.go`: what measures a machine, whatever its system; `specs/gatewaytest/` is the suite every adapter passes.
6. `internal/infrastructure/linux/` and `specs/fake/`: the load and the processors asked through the handle, and the adapter of proofs.
7. `display/activity.ts`, `specs/activity_test.go`: the body of the page, and every declared outcome, on a clock and a meter held in memory.

`extension.yaml`, `skill/SKILL.md` and `display/contract.ts` are generated from the value by `make skeleton-generate`.

## Owns

- The measure of a machine at work, the rule of when a sample is due, and the judgement of a machine that is overloaded.
- The call `activity.show`, and every error code that starts with `activity.`.
- The page `activity` and the line it says, the check `overloaded`, the job `sample`, the history `samples`.
- The contract `Meter` and its adapters: how a system says its load.

## Never

- Reading the time: the core tells the job when it runs, so the same job is proved on a clock held in memory.
- A file of its own for what it measured: the core keeps the history and bounds it.
- A timer of its own: the core beats, and the configuration says how far apart two samples are.
- A command run by itself: the meter asks the machine through the handle.
- The log of what happened in the product: `journal`, a primitive.

## What is a seed here

- One measure, the load against the processors; memory, disk and network are the same job with a wider sample.
- One meter, for a machine that runs Linux; a machine that runs macOS is a second adapter of the same contract.
- The history of a machine that is deleted stays in the project; the core will forget it with the machine.
- The line of the page is words alone; a drawing in the menu bar waits for that face to be written.
