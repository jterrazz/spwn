# ADR-001: An effect writes to a file of its own

**Status:** Proposed
**Date:** 2026-11-30

## Context

An effect's undo is a list of fixed steps, so it cannot restore a value it never read. An undo that unsets `gpg.format` would delete a key you had set before Spwn came.

## Decision

An effect writes only what is its own. `git-signing` writes its keys to a file Spwn owns, `~/.config/git/spwn-signing`, and its undo removes that file and the one line that reads it. A key you already had is never read, saved or deleted.

- Git reads the file through one `includeIf.gitdir:/.path` line. Its condition holds in every repository, and git opens it at the end of the global configuration, after your keys. A plain `include.path` line would join your own earlier `[include]` section, where your keys would win.
- Where a program reads no file through another, an effect may write a whole key that is Spwn's alone, one no user sets. Its undo deletes that key.
- A setting that needs a key you may already hold, on a program with no include, has no effect. The effect is refused.

Saving a key's old value before an effect and restoring it on undo was rejected: the value could change in between.

## Consequences

- Git writes no file in a folder that is not there, so the effect first makes `~/.config/git`. Its undo leaves the folder, which may be yours.
- Spwn supports git 2.30 and later, since the undo uses `--fixed-value`.
