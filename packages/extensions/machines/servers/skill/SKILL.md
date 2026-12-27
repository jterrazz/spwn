---
name: servers
description: Keep a machine running as a server, and check that it answers.
---

# servers

Keep a machine running as a server, and check that it answers.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## servers list

List the machines marked as servers: whether each answers, whether its health check does, and whether it is kept running.

```sh
spwn-next servers list --on mini-web
```

Usage: `spwn-next servers list [--on <machine>] [--json]`

- `--on`: the machine it answers for; every machine of this Mac, or the one spwn use chose, when it is left out

When it fails:

- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## servers enable

Mark a machine as a server: Spwn starts it when Spwn opens and when it stops by itself, until you stop it, and asks its check every minute.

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
- `servers.declared` (refused, exit 2): the Machinefile the machine follows says under `extensions:` that it is no server, and the file wins, which Spwn never rewrites, so nothing changed. Repair: set `servers` to `on` under `extensions` in the followed file, then check `spwn servers list --on <machine>`.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## servers disable

Make a server an ordinary machine again: it keeps running, and nothing is deleted.

```sh
spwn-next servers disable --on mini-web --yes
```

Usage: `spwn-next servers disable [--on <machine>] [--by-file] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--by-file`: only take back the yes to keep running a machine its Machinefile makes a server; refused when none does any more
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `servers.not-a-server` (refused, exit 2): the machine is no server, so there is nothing to disable. Repair: nothing to do: `spwn servers list` names the servers.
- `servers.not-by-file` (refused, exit 2): no Machinefile makes this machine a server any more, so nothing changed. Repair: see what it is now with `spwn servers list --on <machine>`, then decide again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
