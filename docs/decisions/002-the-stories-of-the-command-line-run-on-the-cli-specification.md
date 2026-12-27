# ADR-002: The stories of the command line run on the cli specification of `@jterrazz/test`

**Status:** Proposed
**Date:** 2026-11-30

## Context

A story of the command line is a document: a `description`, a `fixture`, then `runs`, each a command with its exit status and both its streams. The `storied` rule reads that format to count what is told. A reader of the format kept here would be a second copy of the framework's own.

## Decision

The stories run on the `cli` specification of `@jterrazz/test`. `apps/cli` is a member of the workspace. Its stories run the program [built once before them](../../apps/cli/specs/__setup__/built.ts), and each run gets a home under its own working directory, with the variables that lead out of it removed. A story names its ground by its `fixture`, in the `__fixtures__/` of the lowest folder its stories share.

## Consequences

- Every key of the format is read by its one reader, the framework's. A key it adds is usable the day it ships.
- The framework gives a run no terminal, so the form a person reads is proved by tests of its own.
