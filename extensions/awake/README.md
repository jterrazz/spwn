# awake

Keep a machine from sleeping while work runs on it, and say when it is kept.

A keep-awake holds a Mac by `caffeinate -i -t` for a term from one minute to a day, or until an hour of the Mac's own day, while the program that asked it is open; on the Mac the engine runs on, `caffeinate -w` watches the engine's process, so even an engine killed with no word lets the Mac go. A virtual machine a Mac runs sleeps and wakes with that Mac, so it is refused before anything runs in it, even one running macOS that answers `pmset` as a Mac does (`awake.follows-its-mac`, which names keeping This Mac awake instead); a machine with no `pmset` is no Mac, and is refused as well.

```sh
.artifacts/go/spwn awake show this-mac
.artifacts/go/spwn awake keep this-mac 4h
.artifacts/go/spwn awake keep this-mac until 18:00   # ends at that hour of the Mac's day
.artifacts/go/spwn awake keep this-mac 4h --battery  # stays once the Mac is unplugged
.artifacts/go/spwn awake off this-mac
```

## Read it in five minutes

1. `extension.go`: the declaration: three calls, the page, the job `guard` and the history `ends`.
2. `contract/awake.go`: the calls, their documents, each way they fail and its repair.
3. `internal/domain/awake.go`: the rules, pure: a term, a length or an hour's next coming, the power read from `pmset -g batt`, and the one rule that refuses a start and ends a keep-awake.
4. `internal/application/awake.go`: one use case per call, the guard at each beat, the line of the overview. The Mac's clock is read by `date -u`, and its time zone by `date +%z` for an hour, never the host's.
5. `page/awake.go`: the presenter, which folds what `awake.show` answered into the desktop's Awake page of one Mac; it asks for nothing.
6. `__legacy__/go/extensions/awake/specs/awake_test.go`: the conformance suite of the API, then every declared outcome, on the fake Mac of `__legacy__/go/specs/systems`.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- Whether a Mac is kept from sleeping, for which term, what is left of it, whether it stays on battery, and whether it stays with its lid closed.
- The rule of the power: a keep-awake that stays on battery needs one; unplugged, one not asked to stay does not hold; at 20 % or less on battery none holds. It refuses a start and, at each beat, ends what holds, remembering why.
- The calls `awake.show`, `awake.keep`, `awake.off`, and every error code that starts with `awake.`.
- The page `awake`, the job `guard`, the history `ends`.

## Never

- Running a command by itself: the handle is its only way to a Mac, and a plan it declares, which the engine runs through the one port of root, its only way to root.
- Reading the host's clock: a term is counted on the Mac's own clock.
- Keeping a keep-awake past the engine's shutdown: it is held in memory, and the end of the engine's stdin or SIGTERM lets the Mac go as the engine ends (`__legacy__/go/app/specs/hold_test.go`); on the Mac the engine runs on, `caffeinate -w` lets it go even when the engine is killed with no word.
- Holding a machine that is no Mac.

## What is a seed here

- The lid is held by the engine alone, through the one port of root: the extension declares two plans in `Admin` and asks for one by its name, never holding nor running a step as root. `--lid` is the plan `hold-lid`, one admin step, `pmset -a disablesleep 1`, whose rights are given back as soon as it ran; however the keep-awake ends, the lid sleeps again by the plan `free-lid`, `pmset -a disablesleep 0`, asked on its own, since no authorization outlives its plan (ADR-011). A second `--lid` while one holds the lid lets the first go, its lid asleep again, before it asks: refused, it leaves nothing held, and its refusal says the first was let go. A record, the history `lid`, says the lid may be held before its step runs and is cleared once it sleeps again; the engine waits, as it ends, for every hold to let the lid go, and as it opens, a record an engine killed while it held left set lets the lid sleep again once, through the same port. This Mac's port has no face to ask through yet, so there `--lid` is refused as `system.root-refused` before anything runs, and no plan of a guest is let in. What the hold must attest on a real MacBook, a lid held for hours past sudo's ticket and an engine killed while it holds included, is the pending case `specs/acceptance/awake/a-lid-held-closed-and-let-sleep-again-are-each-asked-on-their-own.md`.
- A Mac the engine reaches by `ssh` is held for its whole term when the engine is killed with no word: no process there can be watched, so only a shutdown lets it go. That the real `caffeinate -w` ends with an engine killed with SIGKILL waits, with the other cases of `caffeinate`, for the macOS run of `packages/test/systems`.
- No moment is said: the page says the term and what is left, never the hour it began or ends.
- A Mac kept awake by another program, or by Never sleeps in its settings, is not read: only what this program holds is.
- Heavy thermal pressure and Low Power Mode are not read, so neither ends a keep-awake.
