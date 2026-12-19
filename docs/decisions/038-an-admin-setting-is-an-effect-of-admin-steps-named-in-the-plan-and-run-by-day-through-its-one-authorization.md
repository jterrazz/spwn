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
7. **The three settings** are `never-sleeps` (`/usr/bin/pmset -a sleep 0`), `restart-after-power-cut` (`/usr/sbin/systemsetup -setrestartpowerfailure on`) and `firewall` (`/usr/libexec/ApplicationFirewall/socketfilterfw --setglobalstate on`), each taking `on` alone, each step a script run by `/bin/sh`'s absolute path that names its program by its own. `encrypted-dns` (a configuration profile macOS installs only by the owner in System Settings) and `spotlight-exclude` (Spotlight's own file, which macOS opens only to a program granted Full Disk Access) are neither root steps nor defaults, and stay owed.
8. **An undo gives back what the Mac held before Spwn, as a default's does (ADR-037).** The first set reads the state before (`pmset -g custom`'s wait before sleep on each power source, `systemsetup -getrestartpowerfailure`, `socketfilterfw --getglobalstate`) into a file of `/var/db/spwn/settings/`, which only root writes, and never writes it again while it is kept; a state it cannot read stops the set with nothing changed. The undo gives that state back only while the Mac holds Spwn's value still, then forgets the file: a firewall, a restart or a Mac that never slept before Spwn is left so, and a value he set since is his. With nothing kept, the undo leaves the Mac as it is.

## Consequences

- The plan of his always-on Mac names three admin commands, asked once, by day; his Mac mini's hand-run `sudo pmset` becomes a line of his repository.
- His Mac mini's `sleep 0`, set by hand before Spwn, stays when `never-sleeps` is dropped; a firewall he had on stays on. The price is one root file a setting, `/var/db/spwn/settings/<name>.before`, kept while the setting holds.
- A virtual Mac cannot restart after a power cut: `systemsetup -getrestartpowerfailure` answers `Not supported on this machine`, so the set stops there with nothing kept, and the plan with it (seen on a macOS 26.6.2 guest).
- HYPOTHESIS (2026-12-15): on the owner's Mac, the three commands run as root from the child of a plan of the app's engine need no grant of TCC. The guest proved them with `sudo -n` over ssh; the one read that settles it is the acceptance case of ADR-035, run from the app.
