# ADR-038: An admin setting is an effect of admin steps, named in the plan and run through its one authorization

**Status:** Proposed
**Date:** 2026-12-15

## Context

Some settings of a Mac only root can change: the firewall, a Mac that never sleeps, a Mac that starts again after a power cut. A plan has one authorization through the one port of root ([ADR-011](011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md)), the key `settings` carries out its own steps ([ADR-023](023-a-key-of-the-core-carries-out-its-own-steps-through-the-one-authorization-of-the-plan.md)), and the app's own engine asks you ([ADR-035](035-on-this-mac-the-apps-own-engine-asks-the-owner-for-root-by-a-dialog-of-macos.md)).

## Decision

1. **An effect is admin or not, as a whole.** Every step of an admin effect is an admin step, its program named by its absolute path. The engine holds it to that, and refuses a step that reaches root by itself. Any other effect's steps run as the user.
2. **Its manifest says so where you read it.** The setting of an admin effect says `sudo: true` beside `effect: true`. Rule S-08 holds the two equal.
3. **The plan names each admin step**, with its exact command, beside the setting's own line (`set firewall to on`), so the plan's one authorization is asked for them and the digest covers them. Only a step the plan named runs, once.
4. **With your word, never over ssh.** Nothing applies a file by itself ([ADR-049](049-a-machine-changes-only-when-its-file-is-applied.md)). The host's port refuses an admin step in a run nobody watches, and when no app's engine can draw the question.
5. **`settings set` and `settings unset` refuse an admin setting** (`settings.admin-step`): a call holds no authorization, and nothing runs.
6. **This Mac is changed only by an effect that says it may**: the admin settings, which change what macOS keeps for the system, and the Dock. Any other stays `settings.not-here-yet`.
7. **The three settings** are `never-sleeps` (`pmset`), `restart-after-power-cut` (`systemsetup`) and `firewall` (`socketfilterfw`), each taking `on` alone.
8. **An undo gives back what the Mac held before.** The first set reads the state before into a file of `/var/db/spwn/settings/`, which only root writes, and never writes it again while it is kept. A state it cannot read stops the set with nothing changed. The undo gives that state back only while the Mac still holds Spwn's value, then forgets the file. With nothing kept, the undo leaves the Mac as it is.

## Consequences

- The plan of an always-on Mac names three admin commands, asked once.
- A firewall that was on before Spwn stays on when its setting is dropped, and a value you set since is yours.
- A virtual Mac cannot restart after a power cut, so the set of that setting stops there with nothing kept.
- The commands are proved in a macOS guest with `sudo -n`. Run from the app on a real Mac, they are part of the same pending case as ADR-035's.
