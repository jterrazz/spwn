---
name: accounts
description: Sign a machine in to the services its tools need.
---

# accounts

Sign a machine in to the services its tools need.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## accounts list

List the sign-ins a machine is offered, and who is signed in to each.

```sh
spwn-next accounts list --on dev
```

Usage: `spwn-next accounts list [--on <machine>] [--service <service>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--service`: read just this service by its name

When it fails:

- `accounts.no-provider` (not-found, exit 2): no entry of the store offers a sign-in under that name. Repair: run `spwn accounts list --on <machine>` to see the available services.
- `accounts.machine-off` (refused, exit 2): the machine is stopped, so nobody can be read or signed in on it. Repair: start it with `spwn machines start <machine>`, then run it again.
- `accounts.machine-unmade` (refused, exit 2): the machine is not made yet, so nobody can be read or signed in on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer as its entry says it does. Repair: check that the program of the service is installed there and answers, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## accounts sign-in

Sign a machine in to a service: show the page to open, and its code if it has one, then wait until it is done, or open its questions at this terminal.

```sh
spwn-next accounts sign-in gh --on dev
```

Usage: `spwn-next accounts sign-in <service> [--on <machine>] [--attended] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<service>`: the service, as accounts list names it
- `--attended`: a person is at this terminal to answer the service; the command line says it by itself

When it fails:

- `accounts.no-provider` (not-found, exit 2): no entry of the store offers a sign-in under that name. Repair: run `spwn accounts list --on <machine>` to see the available services.
- `accounts.already-signed-in` (refused, exit 2): somebody is signed in to this provider already. Repair: nothing to do, or sign out first with `spwn accounts sign-out`.
- `accounts.needs-terminal` (refused, exit 2): this service asks its questions at a terminal, and no person was at one to answer. Repair: run `spwn accounts sign-in <service> --on <machine>` in a terminal of your own.
- `accounts.code-expired` (failed, exit 1): nobody finished the sign-in at the page of the service while its code lasted. Repair: ask for a new code: run `spwn accounts sign-in <service> --on <machine>` again.
- `accounts.page-refused` (failed, exit 1): the provider's program named a page its entry does not allow, so the sign-in was stopped and the page is not shown. Repair: check the program of the service there, and which service it is set to use.
- `accounts.not-ended` (failed, exit 1): the sign-in stopped here, and nothing confirmed that its program ended. Repair: do not use its code: wait until the code is over, then read who is signed in with `spwn accounts list --on <machine>`.
- `accounts.cancelled` (refused, exit 2): the sign-in was cancelled, its program ended on the machine and its code is of no use. Repair: run `spwn accounts sign-in <service> --on <machine>` again when you want it.
- `accounts.words-unknown` (failed, exit 1): the provider's program asked for something in words Spwn does not know, so there is nothing safe to show. Repair: run that command yourself in a terminal of the machine: `spwn machines ssh <machine>` opens one.
- `accounts.sign-in-failed` (failed, exit 1): the provider's program ended before anybody was signed in, as it does after a no at the page of its service. Repair: sign in again; if it ends the same way, run that command yourself in a terminal of the machine, where it says why: `spwn machines ssh <machine>` opens one.
- `accounts.machine-ended` (failed, exit 1): the machine was stopped or restarted, and the sign-in under way ended with it. Repair: check with `spwn machines list` that the machine runs, start it with `spwn machines start <machine>` if it is stopped, then sign in again.
- `accounts.machine-off` (refused, exit 2): the machine is stopped, so nobody can be read or signed in on it. Repair: start it with `spwn machines start <machine>`, then run it again.
- `accounts.machine-unmade` (refused, exit 2): the machine is not made yet, so nobody can be read or signed in on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer as its entry says it does. Repair: check that the program of the service is installed there and answers, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## accounts sign-out

Sign a machine out of a provider.

```sh
spwn-next accounts sign-out gh --on dev --yes
```

Usage: `spwn-next accounts sign-out <service> [--on <machine>] [--plan] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<service>`: the service, as accounts list names it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `accounts.no-provider` (not-found, exit 2): no entry of the store offers a sign-in under that name. Repair: run `spwn accounts list --on <machine>` to see the available services.
- `accounts.not-signed-in` (refused, exit 2): nobody is signed in to this provider. Repair: nothing to do: `spwn accounts list --on <machine>` shows it signed out.
- `accounts.machine-off` (refused, exit 2): the machine is stopped, so nobody can be read or signed in on it. Repair: start it with `spwn machines start <machine>`, then run it again.
- `accounts.machine-unmade` (refused, exit 2): the machine is not made yet, so nobody can be read or signed in on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `accounts.machine-failed` (failed, exit 1): the provider's program did not answer as its entry says it does. Repair: check that the program of the service is installed there and answers, then run it again.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
