---
name: ports
description: See what listens on a machine, and share a port beyond it.
---

# ports

See what listens on a machine, and share a port beyond it.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## ports list

List every listening port by who can reach it: needs you, public, private, this machine only.

```sh
spwn-next ports list --on build
```

Usage: `spwn-next ports list [--on <machine>] [--all] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all`: also list the ports that listen on their machine only; it reads one machine, not every machine

When it fails:

- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## ports share

Reserve a machine's port and share it, with the private network unless another audience is named; the link is printed before anything listens. A guest with no Tailscale signed in is shared through its Mac, which the answer names.

```sh
spwn-next ports share 3000 --on build --to public --confirm public
```

Usage: `spwn-next ports share <port> [--on <machine>] [--to <to>] [--plan] [--confirm public] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number
- `--to`: who may reach it: local, private or public; private when not said
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: with `--to public`, type `public` again to confirm what it opens. Without it the call lists what it opens and stops: ask the person first.

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.reserved` (refused, exit 2): the port is the machine's ssh, 22, or a port of the system, below 1024, which Spwn never shares. Repair: serve the program on a port from 1024 up, then share that one.
- `ports.unknown-audience` (refused, exit 2): the audience is none of local, private and public. Repair: name one of local, private or public after --to.
- `ports.no-tailscale` (refused, exit 2): sharing beyond the machine goes through Tailscale, which the machine does not have. Repair: add the plugin tailscale to the machine, sign it in, then share the port again.
- `ports.signed-out` (refused, exit 2): Spwn could not confirm that Tailscale is signed in on this machine. Repair: run `tailscale status` on the machine and check the connection before sharing again.
- `ports.tailscale-unclear` (refused, exit 2): Tailscale is on the machine and says neither signed in nor signed out, so nothing was shared. Repair: run `tailscale status` on the machine, then start Tailscale there and sign it in; for a guest to be shared through its Mac instead, sign it out there or remove it.
- `ports.taken` (refused, exit 2): the private network already serves something on that port, which Spwn never takes from it, so that port was not shared. Repair: read `tailscale serve status` on the machine, take that entry back if it is yours, then share the port again.
- `ports.no-funnel-port` (refused, exit 2): the internet reaches a machine on three ports alone, 443, 8443 and 10000, and each serves something already. Repair: unshare a public port of the machine, then share this one again.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `spwn ports list --on <machine>` says when the entry is gone.
- `ports.refused` (failed, exit 1): Tailscale refused to serve the port, in the words that follow, so nothing was shared. Repair: do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## ports unshare

Stop sharing a port, and do not share it again until asked.

```sh
spwn-next ports unshare 3000 --on build
```

Usage: `spwn-next ports unshare <port> [--on <machine>] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.not-shared` (refused, exit 2): Spwn does not share that port of the machine. Repair: nothing to do: `spwn ports list --on <machine>` says what is shared.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `spwn ports list --on <machine>` says when the entry is gone.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## ports declare

Say that a port is made public by something outside Spwn, so it is listed as such.

```sh
spwn-next ports declare 8080 --on mini --via lan
```

Usage: `spwn-next ports declare <port> [--on <machine>] [--via <via>] [--url <url>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number
- `--via`: what exposes it: cloudflare-tunnel, tailscale-funnel or lan
- `--url`: where it is reached

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.unknown-route` (refused, exit 2): the route is none of cloudflare-tunnel, tailscale-funnel and lan. Repair: name one of cloudflare-tunnel, tailscale-funnel or lan after --via.
- `ports.bad-url` (refused, exit 2): the URL is not an http or https URL with a host and no user in it, so nothing was declared. Repair: give `--url` a URL such as `https://app.example.com/`, with no user and no password in it.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## ports undeclare

Take a declaration back.

```sh
spwn-next ports undeclare 8080 --on mini
```

Usage: `spwn-next ports undeclare <port> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.not-declared` (refused, exit 2): no declaration names that port of the machine. Repair: nothing to do: `spwn ports list --on <machine>` says what is declared.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## ports https

Make a machine's private links https:// with a certificate, or plain http://; a public link stays https://, the one scheme Funnel takes.

```sh
spwn-next ports https off --on mini
```

Usage: `spwn-next ports https <state> [--on <machine>] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<state>`: on or off
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `ports.unknown-scheme` (refused, exit 2): the word is neither on nor off. Repair: say on for https:// links, or off for plain http://.
- `ports.no-tailscale` (refused, exit 2): sharing beyond the machine goes through Tailscale, which the machine does not have. Repair: add the plugin tailscale to the machine, sign it in, then share the port again.
- `ports.taken` (refused, exit 2): the private network already serves something on that port, which Spwn never takes from it, so that port was not shared. Repair: read `tailscale serve status` on the machine, take that entry back if it is yours, then share the port again.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `spwn ports list --on <machine>` says when the entry is gone.
- `ports.refused` (failed, exit 1): Tailscale refused to serve the port, in the words that follow, so nothing was shared. Repair: do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.machine-off` (refused, exit 2): the machine is stopped, so nothing listens on it, and nothing was changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
