# ADR-027: A document is read by a port of go-yaml's own scanner and parser

**Status:** Proposed
**Date:** 2026-12-02

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The engine's state files, and every document a person writes, were read by the Go through go-yaml v3.0.5, a descendant of libyaml that reads YAML 1.1 in its own way. The TypeScript reads the same files, written by the Go and still on the owner's disk: a file read otherwise loses his data, and a file refused that the Go read stops his program.

The first port (`PLAN-TS-2026-12-01.md` section 10, amendment 14) read through the library `yaml` 2.9.1, a YAML 1.2 parser, behind a screen that refused what the two were known to read differently, and it rejected a full port as too large. An independent read of it found thirteen defects after 100,000 seeded documents had passed: texts read empty under a tag, a line break added to a block text that ends the file, seven shapes the Go refuses read whole, a quoted text on two lines refused, and a screen quadratic on a run of tabs (451 s for 400 kB).

Two ways were weighed:

- (a) Keep the library and repair the screen, one class at a time.
- (b) Port go-yaml's reader, scanner, parser and node composer by hand, and drop the library and the screen.

## Decision

(b). `core/kernel/schema` holds a line-by-line port of go-yaml v3.0.5's `readerc.go`, `scannerc.go`, `parserc.go`, and of the node composer and the resolver of `decode.go` and `resolve.go`. The library `yaml` leaves the workspace.

The screen predicted one scanner from the text in front of another, so each campaign found a new class, and what go-yaml answers rests on state no screen sees: the 512 bytes it looks ahead for a comment, the window of its reader that decides which error is told first, the mark it checks on the first bytes of its buffer. A port has translation errors alone, which a differential against the Go finds, where the screen had gaps of grammar without end.

Amendment 14's rejection of the full port is overturned by this; its rule that a file the Go wrote is never refused stands.

The port keeps go-yaml's quirks where a document can show them, its words for a refusal and the line it names. It differs on purpose in four places, each a row of `specs/port/divergences.md` (kept in git, retired with the differential on 2026-12-23), "The schema": a file past 4,194,304 bytes, a nesting past 256 levels, a yes or no written otherwise than `true` or `false`, and the refusals of one file past the first thousand.

## Consequences

- The port is about 3,000 lines of TypeScript in the kernel brick, with no dependency. A new go-yaml is not followed: the oracle is frozen at v3.0.5, and that is what the files on disk were written against.
- The differential is in the gate (`core/kernel/schema/__tests__/composer.test.ts`): 6,000 seeded documents, every word of the resolver and 4,000 seeded scalars, the documents the first port read wrong, and the two state files the oracle keeps under `internal/`, each compared place by place and sentence by sentence. It needs the Go toolchain, as `make oracle-skeleton` does, until the oracle is retired; the answers it compares against must be frozen as fixtures before that day.
- A reading is linear: every hostile shape of 400 kB is read under a bound in `tree.test.ts`, runs of tabs among them.
- A document nested past 256 levels is refused where the Go read it up to 10,000. No file the engine writes nests past ten.
