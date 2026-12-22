---
name: servers
description: Mark a machine as a server, and check that it answers each time its servers are listed.
---

# servers

Mark a machine as a server, and check that it answers each time its servers are listed.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## servers list

List the machines marked as servers: whether each answers, and whether its health check does.

```sh
spwn-next servers list --on mini-web
```

Usage: `spwn-next servers list [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## servers enable

Mark a machine as a server, with the check asked each time its servers are listed. Spwn does not bring it back when it stops.

```sh
spwn-next servers enable --on mini-web --check https://web.example/health --confirm mini-web
```

Usage: `spwn-next servers enable [--on <machine>] [--check <check>] [--plan] [--confirm <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--check`: what Spwn asks to know the server is healthy: an http or https URL, or host:port; given again, it replaces the check
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<machine>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `servers.bad-check` (refused, exit 2): the check is neither an http or https URL with a host, nor a host and a port from 1 to 65535, so nothing changed. Repair: give `--check` a URL such as `https://web.example/health`, or a host and a port such as `web:5432`.
- `servers.declared` (refused, exit 2): the Machinefile the machine follows says under `extensions:` whether it is a server, and the file wins, which Spwn never rewrites, so nothing changed. Repair: set `servers` to `on` or `off` under `extensions` in the followed file, then check `spwn servers list --on <machine>`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## servers disable

Make a server an ordinary machine again: it keeps running, and nothing is deleted.

```sh
spwn-next servers disable --on mini-web --yes
```

Usage: `spwn-next servers disable [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `servers.not-a-server` (refused, exit 2): the machine is no server, so there is nothing to disable. Repair: nothing to do: `spwn servers list` names the servers.
- `servers.declared` (refused, exit 2): the Machinefile the machine follows says under `extensions:` whether it is a server, and the file wins, which Spwn never rewrites, so nothing changed. Repair: set `servers` to `on` or `off` under `extensions` in the followed file, then check `spwn servers list --on <machine>`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
