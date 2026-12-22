# servers

Mark a machine as a server, and check that it answers each time its servers are listed.

In this build, server mode records a switch and an optional check run from the machine.
It does not start the machine, bring it back when it stops, expose it to others or keep it from deletion.

A stopped throwaway can still qualify for [automatic deletion](../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
To keep `dev`, run `spwn machines keep dev` and check its status.

## Owns

- The [server switch and optional check](contract/servers.ts) for a machine.
- [Reading the server](internal/application/servers.ts) and
  [presenting the result](internal/application/page.ts).

## Never

- Restarts a machine in response to a failed health check.
- Stops the machine or deletes it when server mode is disabled.

## Is a server running, answering or kept?

These are three separate facts.

| Fact                             | Where to read it     | What the server mark changes |
| -------------------------------- | -------------------- | ---------------------------- |
| The machine runs                 | `spwn machines list` | Nothing                      |
| The machine and its check answer | `spwn servers list`  | The check is asked and shown |
| Its disk is kept from upkeep     | `spwn machines keep` | Nothing                      |

A throwaway marked as a server stays a throwaway: an upkeep rule can delete it
once it is stopped, until `spwn machines keep` keeps it.

## Which switch wins?

A followed Machinefile takes precedence over the saved switch. Under `extensions`,
`servers: off` blocks enable. With `servers: on`, enable can replace the check
but disable refuses. Change the declaration in the file to change that choice.
Without a declaration or a saved choice, the switch is off. There is no
server flag on `machines create`. Enable asks for `--confirm dev` for a machine
named `dev`. Disable asks for bare `--yes`. Neither changes the Machinefile,
needs admin rights or runs a command to change the machine.

## What does a check tell me?

`spwn servers list --on dev` can report `server: true` and `up: false` together.
The machine must answer a command before it can run its [probe](internal/domain/check.ts).
An HTTP or HTTPS URL or a host and port are checked **from that machine**.
The probe allows five seconds and follows no redirects. A missing `curl`
or `nc` can give the same `silent` result as a failed check. Success says
nothing about reachability from outside. The list covers one selected
machine at a time. Spwn keeps the last check, with no uptime history.
Give the check on enable. The Machinefile controls only the switch. Disabling keeps the
saved check, and so does a [normal reset](../../core/engine/memory/README.md#what-does-reset-erase).

**Keep secrets out of the check URL.** The ordinary answer shows the path and
hides the query and fragment. The [history](internal/application/servers.ts)
stores the whole URL. A memory dump can contain it. The [probe](internal/domain/check.ts)
passes it whole to `curl`.

[Call specs](specs/servers/calls/) cover changing the switch and reading health.
[Page specs](specs/servers/page/) cover the representation of those states.
