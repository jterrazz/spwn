# ADR-119: A plan names the files its packages declare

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
3. **The plan names each declared file before the run.** Under each line apply acts on, one row a file a package declares, `new` or `exists` as the machine the plan is read on holds it, and how much of it is written (`whole`, `block`, `merged beside yours`). An app's line names the files of each setting the app brings too, under that setting and `brought by` the app, since its install applies them. `--diff` draws the block a package states and names every file it has no text for. The copies of the machine's `spwn` skill, written at the run's end where they differ, are named by every plan.
4. **What cannot be named is said.** An app whose method runs a script and whose package declares no file reads `runs a script: its writes are not declared`, in the plan and before its install.
5. **An install says what it brings before it applies it.** `apps install` says each setting an app brings, the app that brings it and the files it writes, on a line of its own before the setting is applied.
6. **In a world, a setting that writes an undeclared file fails.** There, the appliers that write a file through the machine's files (`touch`, `dotfile`, `git-aliases`, the shell block) write through witnessed files, and an apply that wrote a file its package does not declare, outside Machines' own folders, ends as that error. A test applies every such setting of the built-in catalog the same way, and the adapter of `tailscale-cli` holds it to its declared file in its own test.

## What a plan does not name

The plan is as true as the declarations it reads, and they are held only where a witness sees the write.

- **A real apply is not witnessed.** The witness is wired in a world alone; on a machine the appliers write through its own files.
- **A child process is not seen.** A witness sees what goes through the machine's files, never what a program started by an applier writes. The settings written that way, and the ones whose port writes files of its own, are one list a test holds to the catalog (`unwitnessed`, `apps/engine/catalog/witnessed_test.go`): `git-identity` and `git-signing` (`git config --global`), `github-login` (`gh`), `dock-reset` and `dock-spacer` (`defaults`, the Dock), `dns`, `spotlight-exclude`, `restart-after-power-cut`, `sshd` and `backup-exclusions` (the Mac's own commands), `ssh-key`, `autologin` and `lock-after-login` (the Mac's own commands and files), the `authorized-keys` settings (an account's `authorized_keys`), and `tailscale-cli`, written on a real Mac alone. A `reload` a dotfile runs is a child process too.
- **An app's install is a manager's or an installer's own program.** Its declared rows are a promise the package makes, held by a test that finds each line of a declared block in the package's script, not by a measure of the run. An app a manager installs (`brew`, `apt`, a release from GitHub) declares nothing and says nothing: what its formula or its package writes in a home is not known to Machines.
- **A setting an app brings that declares no file has no row** in the plan; an install still says its line.

## Consequences

- `desktop-session` declares its two shell files with their block, its units and its lingering under `writes`; its Disk keeps the folders it makes. `tailscale-cli` declares the command it writes.
- **Not measured yet**: what a third-party installer, or a package a manager installs, writes in the home beyond its declared rows (`~/.cargo/env` was seen in the same VM). The measure the lot planned, a home listed by path and hash before and after an apply in a throwaway Linux guest, is owed ([TODO](../../TODO.md)).
- An apply still runs what the plan named with no question between the two, a script whose writes are not declared included: asking before such a step would stop every unattended apply (a VM's first boot, the night), so whether it asks, and where, is a later decision, as is a way to refuse one file or a setting an install brings.
