# ADR-002: The stories of the command line run on the cli specification of `@jterrazz/test`

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-24):** the program is TypeScript, and no story runs `go build`. The stories run the program [built once before them](../../app/cli/specs/__setup__/built.ts).

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A story of the command line is a document of `@jterrazz/test`, the `cli` kind: a `description`, a `fixture`, then
`runs`, each a command with its exit status and both its streams. The `storied` rule reads that format to count what
is told. Until now `app/specs/story_test.go` ran every story with a reading of the format of its own, a second copy of
it in Go, on the judgment that the framework could not run them. That judgment was never tried, and the repository
already holds TypeScript members and `@jterrazz/test` 19 in its root `package.json`.

One trial on domekitchen-linux-mini, on 2026-11-30, ran `machinefile/apply-without-its-file.spec.yaml` through the
`cli()` project of `@jterrazz/test` 19.0.1, on the Go binary built first, with a host whose one machine is running laid
by a fixture: `vitest --run` exited 0, one test passed, and the same document with a wrong exit exited 1, naming the
mismatch at the line of the document.

## Decision

The stories run on the cli specification of `@jterrazz/test`. `app/cli` is a member of the workspace, a private `cli`
in the toolchain's words: its runner, `app/cli/specs/stories/cli.specification.ts`, builds the binary with `go build`
and hands every run a home under the run's working directory, with the variables that lead out of it removed. A story
names its ground by its `fixture`: the host whose one machine, `dev`, is running is the fixture `dev-running/`, in
the `__fixtures__/` of the lowest folder its stories share, a `tart` that answers its list and refuses every other
call. The Go copy of the format is deleted.

## Consequences

- Every key of the format is read by its one reader, the framework's; a key it adds is usable the day it ships.
- A story runs in `pnpm -r test`, after the Go module, and no longer in `make skeleton`.
- The framework gives a run no terminal, so the human form, which a person reads, is still proved by a Go test,
  `app/cli/specs/refusals_test.go`.
- The journey across the program, `app/specs/story_test.go`, stays a Go test: it starts and deletes a machine, so its
  hypervisor keeps state, which `standin.Hypervisor` holds.
