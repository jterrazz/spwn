---
name: awake
description: Keep a machine from sleeping while work runs on it, and say when it is kept.
---

# awake

Keep a machine from sleeping while work runs on it, and say when it is kept.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## awake show

Say whether a Mac is kept from sleeping, until when, and how it is powered.

```sh
spwn-next awake show this-mac
```

Usage: `spwn-next awake show [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `awake.follows-its-mac` (refused, exit 2): the machine is a virtual machine a Mac runs: it sleeps and wakes with that Mac, so a keep-awake of its own would hold nothing. Repair: keep the Mac it runs on awake instead: `awake keep "This Mac" <term>`.
- `awake.not-a-mac` (refused, exit 2): the machine has no power manager of a Mac: a machine that is no Mac sleeps and wakes with the Mac it runs on. Repair: keep the Mac it runs on awake: `awake keep <mac> <term>`.
- `awake.unreadable` (failed, exit 1): the Mac did not say how it is powered, or what its clock says, as a Mac says it. Repair: check that the Mac is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## awake keep

Keep a Mac from sleeping when idle, for a term from one minute to a day.

```sh
spwn-next awake keep this-mac 4h
```

Usage: `spwn-next awake keep <for...> [--on <machine>] [--lid] [--battery] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<for...>`: how long, from 1m to 24h, as 30m or 4h, or until an hour of the Mac's day, as until 18:00
- `--lid`: stay awake with the lid closed
- `--battery`: stay awake on battery

When it fails:

- `awake.follows-its-mac` (refused, exit 2): the machine is a virtual machine a Mac runs: it sleeps and wakes with that Mac, so a keep-awake of its own would hold nothing. Repair: keep the Mac it runs on awake instead: `awake keep "This Mac" <term>`.
- `awake.out-of-bounds` (refused, exit 2): the term is not a length from 1 minute to 24 hours. Repair: ask a term such as 30m, 4h or 24h.
- `awake.lid-refused` (refused, exit 2): holding the lid closed runs `pmset` as root, and the one port of root did not give the rights, in the words that follow, so nothing ran: a keep-awake that held without the lid still holds, and one that held the lid was let go before the ask, as the sentence says. Repair: ask it again and give the rights when Spwn asks for them, or ask the keep-awake without --lid.
- `awake.lid-not-held` (failed, exit 1): the rights were given, and the Mac still did not let its lid close without sleep, so nothing holds it. Repair: ask the keep-awake without --lid, and keep the lid open.
- `awake.no-battery` (refused, exit 2): the Mac has no battery, so it cannot be kept awake on one. Repair: ask the keep-awake without --battery.
- `awake.unplugged` (refused, exit 2): the Mac draws from its battery, and unplugging ends a keep-awake not asked to stay on battery. Repair: plug the Mac in, or ask it with --battery.
- `awake.battery-low` (refused, exit 2): the Mac draws from a battery at 20 % or less, which ends every keep-awake. Repair: plug the Mac in, then ask it again.
- `awake.not-a-mac` (refused, exit 2): the machine has no power manager of a Mac: a machine that is no Mac sleeps and wakes with the Mac it runs on. Repair: keep the Mac it runs on awake: `awake keep <mac> <term>`.
- `awake.unreadable` (failed, exit 1): the Mac did not say how it is powered, or what its clock says, as a Mac says it. Repair: check that the Mac is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## awake off

End the keep-awake of a Mac now, so it sleeps as it is set to.

```sh
spwn-next awake off this-mac
```

Usage: `spwn-next awake off [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `awake.follows-its-mac` (refused, exit 2): the machine is a virtual machine a Mac runs: it sleeps and wakes with that Mac, so a keep-awake of its own would hold nothing. Repair: keep the Mac it runs on awake instead: `awake keep "This Mac" <term>`.
- `awake.not-kept` (refused, exit 2): no keep-awake holds the Mac. Repair: nothing to do: `awake show <machine>` says it sleeps normally.
- `awake.not-a-mac` (refused, exit 2): the machine has no power manager of a Mac: a machine that is no Mac sleeps and wakes with the Mac it runs on. Repair: keep the Mac it runs on awake: `awake keep <mac> <term>`.
- `awake.unreadable` (failed, exit 1): the Mac did not say how it is powered, or what its clock says, as a Mac says it. Repair: check that the Mac is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
