---
name: ports
description: See what listens on a machine, and share a port beyond it.
---

# ports

See what listens on a machine, and share a port beyond it.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## ports list

List every listening port by who can reach it: needs you, public, private, this machine only.

```sh
spwn-next ports list --on build
```

Usage: `spwn-next ports list [--on <machine>] [--all] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all`: also list the ports that listen on their machine only

When it fails:

- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## ports share

Reserve a machine's port and share it, with the private network unless another audience is named; the link is printed before anything listens.

```sh
spwn-next ports share 3000 --on build --to public --confirm public
```

Usage: `spwn-next ports share <port> [--on <machine>] [--to <to>] [--confirm public] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number
- `--to`: who may reach it: local, private or public; private when not said
- `--confirm`: with `--to public`, type `public` again to confirm what it opens. Without it the call lists what it opens and stops: ask the person first.

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.reserved` (refused, exit 2): the port is the machine's ssh, 22, or a port of the system, below 1024, which Spwn never shares. Repair: serve the program on a port from 1024 up, then share that one.
- `ports.unknown-audience` (refused, exit 2): the audience is none of local, private and public. Repair: name one of local, private or public after --to.
- `ports.no-tailscale` (refused, exit 2): sharing beyond the machine goes through Tailscale, which the machine does not have. Repair: add the plugin tailscale to the machine, sign it in, then share the port again.
- `ports.signed-out` (refused, exit 2): Tailscale on the machine is signed in to no private network, so nothing beyond the machine can reach it. Repair: sign Tailscale in on the machine, then share the port again.
- `ports.taken` (refused, exit 2): the private network already serves something on that port, which Spwn never takes from it, so nothing was shared. Repair: read `tailscale serve status` on the machine, take that entry back if it is yours, then share the port again.
- `ports.no-funnel-port` (refused, exit 2): the internet reaches a machine on three ports alone, 443, 8443 and 10000, and each serves something already. Repair: unshare a public port of the machine, then share this one again.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `ports list --on <machine>` says when the entry is gone.
- `ports.refused` (failed, exit 1): Tailscale refused to serve the port, in the words that follow, so nothing was shared. Repair: do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.released` (refused, exit 2): the ports this machine shares are still run by the released Spwn. Repair: share it from the released Spwn, which runs this machine's table of Tailscale until Spwn Next replaces it, or share a port of a machine Spwn Next made.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## ports unshare

Stop sharing a port, and do not share it again until asked.

```sh
spwn-next ports unshare 3000 --on build
```

Usage: `spwn-next ports unshare <port> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<port>`: a port number

When it fails:

- `ports.not-a-port` (refused, exit 2): the port is not a number from 1 to 65535. Repair: name the port by its number, such as 3000.
- `ports.not-shared` (refused, exit 2): Spwn does not share that port of the machine. Repair: nothing to do: `ports list --on <machine>` says what is shared.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `ports list --on <machine>` says when the entry is gone.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.released` (refused, exit 2): the ports this machine shares are still run by the released Spwn. Repair: share it from the released Spwn, which runs this machine's table of Tailscale until Spwn Next replaces it, or share a port of a machine Spwn Next made.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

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
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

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
- `ports.not-declared` (refused, exit 2): no declaration names that port of the machine. Repair: nothing to do: `ports list --on <machine>` says what is declared.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## ports https

Make a machine's private links https:// with a certificate, or plain http://; a public link stays https://, the one scheme Funnel takes.

```sh
spwn-next ports https off --on mini
```

Usage: `spwn-next ports https <state> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<state>`: on or off

When it fails:

- `ports.unknown-scheme` (refused, exit 2): the word is neither on nor off. Repair: say on for https:// links, or off for plain http://.
- `ports.no-tailscale` (refused, exit 2): sharing beyond the machine goes through Tailscale, which the machine does not have. Repair: add the plugin tailscale to the machine, sign it in, then share the port again.
- `ports.still-shared` (failed, exit 1): the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes. Repair: check that Tailscale runs on the machine; `ports list --on <machine>` says when the entry is gone.
- `ports.refused` (failed, exit 1): Tailscale refused to serve the port, in the words that follow, so nothing was shared. Repair: do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again.
- `ports.unreadable` (failed, exit 1): what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed. Repair: check that the machine is running, then run it again.
- `ports.released` (refused, exit 2): the ports this machine shares are still run by the released Spwn. Repair: share it from the released Spwn, which runs this machine's table of Tailscale until Spwn Next replaces it, or share a port of a machine Spwn Next made.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
