# ADR-119: A plan names every file of yours its apply writes

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the plan of the fleet-gaps lot L3; the owner has not ruled.

## Context

On 2026-11-29 an apply in a Linux VM put a block at the top of an existing `~/.bashrc` and created `~/.zshenv`. Neither was in the plan's table nor in its `--diff`. The writer was `desktop-session`, an app carried by a script, whose files were declared as rows of its Disk: the key a plan could have read, `writes`, was a setting's alone, and the plan read no file of any package but a shell block of `~/.zshrc` and a setting's diff.

The owner applies a fleet on his own Mac only when he can read, before saying yes, every file that will be created or changed, `~/.zshrc` and the files beside it above all.

Three ways were weighed:

- **A. Each package declares the files it writes, and the plan prints them.** One key, `writes`, for every kind; one function answers "which files does this package write"; the plan, its `--diff`, its `--json` and an install read that function.
- **B. Read an app's Disk rows of level `settings`.** No new declaration. Refused: those rows are mostly what the app itself keeps once it is used (`~/.gitconfig` under git, `~/.claude/settings.json` under Claude Code), so a plan would say that installing git writes `~/.gitconfig`, which is false.
- **C. Report after the apply what changed.** True, and after the fact: the plan stays silent.

## Decision

1. **`writes` is every kind's.** A package says the files of the owner's it writes when applied or installed: a path, its level, a note, a selector, and a `block`, the exact lines it puts in the file when it writes one block of it. An app's `writes` rows are rows of its Disk too, said once.
2. **One function answers.** `catalog.Package.Files` (a `catalog.Setting`'s `Files` for the machine's own catalogue): what a setting's method names (each file copied or touched, the git config of its aliases, `~/.zshrc` for its blocks), then the `writes` rows. The plan, the footprint page and an install read it; nothing else lists a package's files.
3. **The plan names each file before the run.** Under each line apply acts on, one row a file, `new` or `exists` as the machine the plan is read on holds it, and how much of it is written (`whole`, `block`, `merged beside yours`). `--diff` draws the block a package states and names every file it has no text for. The copies of the machine's `spwn` skill, written at the run's end, are named too, save by a plan with nothing to install or set whose copies are already there.
4. **What cannot be named is said.** An app whose method runs a script and whose package declares no file reads `runs a script: its writes are not declared`, in the plan and before its install.
5. **An install says what it brings before it applies it.** `apps install` says each setting an app brings, the app that brings it and the files it writes, on a line of its own before the setting is applied.
6. **A setting that writes an undeclared file fails a story.** In a world, the settings' appliers write through witnessed files, and an apply that wrote a file its package does not declare, outside Machines' own folders, ends as that error. A test applies every file-writing setting of the built-in catalog the same way.

## Consequences

- `desktop-session` declares its two shell files with their block, its units and its lingering under `writes`; its Disk keeps the folders it makes.
- The rule is enforced where Machines itself writes: a setting's appliers. An app's install is a manager's or an installer's own program; its declared rows are a promise the package makes, held today by a test that finds each line of a declared block in the package's script, not by a measure of the run.
- **Not measured yet**: what a third-party installer, or a package a manager installs, writes in the home beyond its declared rows (`~/.cargo/env` was seen in the same VM). The measure the lot planned, a home listed by path and hash before and after an apply in a throwaway Linux guest, is owed ([TODO](../../TODO.md)).
- An apply still writes what the plan named with no question between the two; a way to refuse one file, or a setting an install brings, is a later decision.
