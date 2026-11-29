# ADR-001: An effect writes to a file of its own

**Status:** Proposed
**Date:** 2026-11-30

## Context

An effect's undo is a list of fixed steps, so it cannot restore a value it never read. `git-signing` unset `gpg.format` and `commit.gpgsign` on undo, which deleted the user's own keys when the machine already held them.

## Decision

The coordinator ruled on lot S1-05/06, and the owner has not yet accepted it. `git-signing` writes its keys only to a file spwn owns, `~/.config/git/spwn-signing`, and git reads that file through one `include.path` line placed after the user's keys. Its undo removes that line and that file. A key the user already had is never read, saved or deleted. The rejected alternative was a core mechanism that saves a key's old value before an effect and restores it on undo.

## Consequences

- The fake systems model `git config --file`, `--add`, `--fixed-value --unset-all` and `--includes --list`, plus `rm -f`. These cases wait for a real run.
- The case of `settings.effect effect` proves the effect from a fresh machine and from the ground `git/signed`.
