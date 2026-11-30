---
name: servers
description: Make a machine a server: one that is kept, reached from outside and brought back when it stops.
---

# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## servers list

List the machines marked as servers: whether each answers, and whether its health check does.

```sh
spwn-next servers list --on mini-web
```

Usage: `spwn-next servers list [--on <machine>] [--all-machines] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all-machines`: answer for every machine of this Mac at once

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.one-machine-or-all` (refused, exit 2): the command was given a machine and every machine at once, so nothing was asked. Repair: give `--on` with one machine, or `--all-machines` alone.

## servers enable

Mark a machine as a server: Spwn starts it with its Mac, watches its health, and asks before anything stops it.

```sh
spwn-next servers enable --on mini-web --check https://web.example/health --confirm mini-web
```

Usage: `spwn-next servers enable [--on <machine>] [--check <check>] [--confirm <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--check`: what Spwn asks to know the server is healthy: an http or https URL, or host:port; given again, it replaces the check
- `--confirm`: type `<machine>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `servers.bad-check` (refused, exit 2): the check is neither an http or https URL with a host, nor a host and a port from 1 to 65535, so nothing changed. Repair: give `--check` a URL such as `https://web.example/health`, or a host and a port such as `web:5432`.
- `servers.declared` (refused, exit 2): the Machinefile the machine follows says it, whether it is a server under `extensions:` or its check as `server-check:`, and the file wins, which Spwn never rewrites, so nothing changed. Repair: write `servers: on` or `servers: off` under `extensions:`, or the check as `server-check:`, in the file the machine follows, then apply it with `spwn machinefile apply`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## servers disable

Make a server an ordinary machine again: it keeps running, and nothing is deleted.

```sh
spwn-next servers disable --on mini-web --yes
```

Usage: `spwn-next servers disable [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `servers.not-a-server` (refused, exit 2): the machine is no server, so there is nothing to disable. Repair: nothing to do: `spwn servers list` names the servers.
- `servers.declared` (refused, exit 2): the Machinefile the machine follows says it, whether it is a server under `extensions:` or its check as `server-check:`, and the file wins, which Spwn never rewrites, so nothing changed. Repair: write `servers: on` or `servers: off` under `extensions:`, or the check as `server-check:`, in the file the machine follows, then apply it with `spwn machinefile apply`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
