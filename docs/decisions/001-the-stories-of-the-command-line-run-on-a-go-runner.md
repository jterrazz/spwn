# ADR-001: The stories of the command line run on a Go runner, in the framework's format

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A story of the command line is a document of `@jterrazz/test`, the `cli` kind: a `description`, a `fixture`, then
`runs`, each a command with its exit status and both its streams. The `storied` rule reads that format, and
`app/specs/stories_test.go` runs every story against the built program.

The `cli` kind of `@jterrazz/test` 19 could run the plain and `--json` runs of these stories. This was judged from
its guides (`docs/guides/cli-specs.md` and `docs/guides/spec-documents.md` of package-test), not by running it. To
run them there, the repository lacks four things, and the framework lacks one:

- The framework gives a command no terminal, so the human form, which a person reads, cannot be a story. Its proof
  stays a Go test, `app/cli/specs/refusals_test.go`.
- `bin` names one program. Here the program is built by `go build` first, so the gate would need that step before
  the suite, in the `Makefile`.
- The tree has no TypeScript member and no vitest project for `app/cli`. Running the stories means adding one,
  only to run them.
- Each story needs a hypervisor that stands in for the real one, made per story by `standin.Hypervisor`. In the
  framework it would be a fixture holding an executable script, set through `env` with `$WORKDIR`.

## Decision

The stories stay documents of the framework's format, and a Go runner runs them. The runner reads the keys it knows
(`description`, `fixture`, `runs` with `command`, `exit`, `stdout`, `stderr`) and refuses a document with any other
key, so a story is never half run. A `fixture` is a folder beside the story, under `__fixtures__/`, spread into the
one project of the story.

## Consequences

- A story moves to the framework unchanged, the day a run can be given a terminal or the repository holds a
  TypeScript member.
- A key the framework adds is refused here until the runner reads it. The runner holds a second reading of the
  format, and the two must keep the same semantics.
- The human form is proved by a Go test beside the stories, not by a story.
