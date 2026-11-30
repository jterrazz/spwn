# ADR-001: An effect writes to a file of its own

**Status:** Proposed
**Date:** 2026-11-30

## Context

An effect's undo is a list of fixed steps, so it cannot restore a value it never read. `git-signing` unset `gpg.format` and `commit.gpgsign` on undo, which deleted the user's own keys when the machine already held them.

## Decision

The coordinator ruled on lot S1-05/06, and the owner has not yet accepted it. `git-signing` writes its keys only to a file spwn owns, `~/.config/git/spwn-signing`, and git reads that file through one `includeIf.gitdir:/.path` line, which names it from the home (`~/`) so it is found whatever folder the global configuration is in, a section of spwn's own whose condition holds in every repository, which git opens at the end of the global configuration, after the user's keys. An `include.path` line would land in a user's own earlier `[include]` section, ahead of his keys, so his keys would win (git 2.43, a bench run of 2026-11-30). Its undo removes that line and that file. A key the user already had is never read, saved or deleted.

The rule is general: an effect writes only what is its own. Where a program reads no file through another, so no file of spwn's own can be laid over the user's, an effect may still write a whole key that is spwn's alone, one no user sets, and then records nothing of the user's: its undo deletes that key. A setting that needs a key the user may already hold, on a program with no include, has no effect: the effect is refused, since its undo could only delete the user's value or restore one it saved. The rejected alternative was a core mechanism that saves a key's old value before an effect and restores it on undo.

## Consequences

- The fake systems model `git config --file`, `--add`, `--fixed-value --unset-all` and `--includes --list`, plus `mkdir -p` and `rm -f`. These cases wait for a real run.
- Git writes no file in a folder that is not there: `git config --file` exits 255 when `~/.config/git` is missing, as it is on a fresh machine (git 2.43, a bench run of 2026-11-30), and the fake refuses it the same way. So the effect first makes that folder, and its undo leaves the folder, which may be the user's.
- The case of `settings.effect effect` proves the effect from a fresh machine with no `~/.config/git`, and from each ground a case lays: `git/signed`, which holds the user's keys and a file of his in `~/.config/git`, and `git/included`, a configuration that opens with `[include]`.
- Spwn supports git 2.30 and later: the undo uses `--fixed-value`, which git 2.30 added.
