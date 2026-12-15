# ADR-038: An admin setting is an effect of admin steps, named in the plan and run by day through its one authorization

**Status:** Proposed
**Date:** 2026-12-15

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner's fleet sets three things only root can change on his Macs: the firewall, a Mac that never sleeps, and a Mac that starts again after a power cut (`layer-host`, `keep-always-on-host` of studio-fleet's v7). The setup plan (RECONCILED 3.7, item 3) has them as settings with an effect and a root step, named in the plan; the owner's ADR-027 (2026-12-13) says how: each admin command named before the one Touch ID, by day only, through the sudo mode that exists. Repo ADR-011 gives a plan one authorization through the one port of root, ADR-023 lets the key `settings` carry out its own steps through `AsRoot`, and ADR-035 names the program that asks the owner on This Mac. Until lot SETUP-L4C an effect's steps all ran as the user: the engine refused an effect whose step claimed root, and no setting changed This Mac (`settings.not-here-yet`).

## Decision

1. **An effect is admin or not, as a whole.** `Effect.admin` says every step of it is an admin step (`Step.asRoot()`), its program named by its absolute path; the engine holds an admin effect's values and undo to that (`asAdmin`, `planned.ts`), and still refuses a step that reaches root by itself. Any other effect's steps run as the user, as before.
2. **Its manifest says so where the owner reads it.** The setting of an admin effect says `sudo: true` beside `effect: true`; rule S-08 holds the two equal, so neither can say root without the other.
3. **The plan names each admin step.** The key `settings` shows an admin setting's steps beside its own line (`set firewall to on`), each with `"root": true` and its exact command, so the Machinefile asks the plan's one authorization for them (`authorize`) and the digest covers them. Its carry runs each only through the `AsRoot` the core hands it, which runs only a step the plan named, once.
4. **By day, with the owner's word, never over ssh.** The carry refuses an admin step when the context holds no given word (the night's never does), as it refuses a restart; the nightly run refuses a plan with an admin step (`machinefile.night-refused`); the host's port refuses a withheld word and a plan when no app's engine can draw the question (ADR-035), so an engine run over ssh or from a terminal takes none.
5. **`settings set` and `settings unset` refuse an admin setting** (`settings.admin-step`): a call holds no authorization, and nothing runs.
6. **This Mac is changed only by an effect that says it may** (`Effect.thisMac`): the admin settings, which change settings macOS keeps for the system, and the Dock, which changes its own defaults; never a file of the owner's git or his keys, which stay `settings.not-here-yet`.
7. **The three settings** are `never-sleeps` (`/usr/bin/pmset -a sleep 0`, undo `sleep 1`), `restart-after-power-cut` (`/usr/sbin/systemsetup -setrestartpowerfailure on`, undo `off`) and `firewall` (`/usr/libexec/ApplicationFirewall/socketfilterfw --setglobalstate on`, undo `off`), each taking `on` alone. `encrypted-dns` (a configuration profile macOS installs only by the owner in System Settings) and `spotlight-exclude` (Spotlight's own file, which macOS opens only to a program granted Full Disk Access) are neither root steps nor defaults, and stay owed.

## Consequences

- The plan of his always-on Mac names three admin commands, asked once, by day; his Mac mini's hand-run `sudo pmset` becomes a line of his repository.
- An undo gives macOS's value back, not the one he held before: `sleep 1`, the restart off, the firewall off. Unlike a default (ADR-037), these keep no mark of what they replaced.
- A virtual Mac cannot restart after a power cut: `systemsetup` answers `Not supported on this machine` with exit 1, and the plan stops there (seen on a macOS 26.6.2 guest).
- HYPOTHESIS (2026-12-15): on the owner's Mac, the three commands run as root from the child of a plan of the app's engine need no grant of TCC. The guest proved them with `sudo -n` over ssh; the one read that settles it is the acceptance case of ADR-035, run from the app.
