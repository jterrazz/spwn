# ADR-027: A document is read by a port of go-yaml's own scanner and parser

**Status:** Proposed
**Date:** 2026-12-02

## Context

YAML has more than one reading, and a Machinefile, a plugin and a file of state must each have exactly one: two readings of a file are two plans. A general library also accepts anchors, aliases and tags no document of Spwn needs, and its behaviour on a hostile file is not Spwn's to bound.

Two ways were weighed: a YAML library behind a screen that refuses what it reads differently, or a reader written here. The screen has to predict a scanner from the text in front of it, and each campaign of random documents found a class it had missed.

## Decision

[`packages/core/kernel/schema`](../../packages/core/kernel/schema/README.md) holds the reader: a port of go-yaml 3.0.5's reader, scanner, parser, node composer and resolver, kept under its license. No YAML library is in the workspace.

It keeps go-yaml's grammar, its words for a refusal and the line it names. It is stricter in four places: a file past 4 MiB, a nesting past 256 levels, a yes or no written otherwise than `true` or `false`, and the refusals of one file past the first thousand.

## Consequences

- The reader is about 3,000 lines in the kernel brick, with no dependency. A newer go-yaml is not followed.
- Its answers are held by fixed ones: documents, words of the resolver and scalars, each compared place by place and sentence by sentence.
- A reading is linear: every hostile shape is read under a bound, runs of tabs among them.
