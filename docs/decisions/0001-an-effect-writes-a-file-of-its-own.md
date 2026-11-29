# An effect writes to a file of its own

Status: Proposed (2026-11-30; the coordinator's ruling on lot S1-05/06, awaiting the owner)

An effect's undo is a list of fixed steps, so it cannot restore a value it never read. `git-signing` therefore writes its keys only to a file spwn owns, `~/.config/git/spwn-signing`, which git reads through one `include.path` line after the user's own keys. Its undo removes that line and that file. A key the user already had is never read, saved or deleted.

Refused: a mechanism in the core that saves what a key held before an effect and restores it on undo.

Proved by the case of `settings.effect effect` in `core/plugin/specs/schema/manifest.cases.yaml`, from a fresh machine and from the ground `git/signed`.
