---
name: accounts
description: Sign a machine in to the services its tools need.
---

# accounts

Sign a machine in to the services its tools need.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## accounts list

List the sign-ins a machine is offered, and who is signed in to each.

```sh
spwn-next accounts list dev
```

Usage: `spwn-next accounts list [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer on the machine as its entry says it does. Repair: check that the machine is running and holds the program, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## accounts sign-in

Start a sign-in on a machine, and answer the code its provider asks to be pasted.

```sh
spwn-next accounts sign-in dev gh
```

Usage: `spwn-next accounts sign-in <service> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<service>`: the service, as accounts list names it

When it fails:

- `accounts.no-provider` (not-found, exit 2): no entry of the store offers a sign-in under that name. Repair: run `accounts list <machine>` to read the names, or add `store/sign-in/<name>/entry.yaml`.
- `accounts.already-signed-in` (refused, exit 2): the machine is signed in to this provider already. Repair: nothing to do, or sign out first with `accounts sign-out`.
- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer on the machine as its entry says it does. Repair: check that the machine is running and holds the program, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## accounts sign-out

Sign a machine out of a provider.

```sh
spwn-next accounts sign-out gh --on dev --yes
```

Usage: `spwn-next accounts sign-out <service> [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<service>`: the service, as accounts list names it
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `accounts.no-provider` (not-found, exit 2): no entry of the store offers a sign-in under that name. Repair: run `accounts list <machine>` to read the names, or add `store/sign-in/<name>/entry.yaml`.
- `accounts.not-signed-in` (refused, exit 2): nobody is signed in to this provider on the machine. Repair: nothing to do: `accounts list <machine>` shows it signed out.
- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer on the machine as its entry says it does. Repair: check that the machine is running and holds the program, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
