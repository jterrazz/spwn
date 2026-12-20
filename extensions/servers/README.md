# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

In this build, server mode records a switch and an optional check run from the machine.
It does not start or restart the machine, expose it to others or keep it from deletion.

A stopped throwaway can still qualify for [automatic deletion](../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
To keep `dev`, run `spwn machines keep dev` and check its status.

## Owns

- The [server switch and optional check](contract/servers.ts) for a machine.
- [Reading the server](internal/application/servers.ts) and
  [presenting the result](internal/application/page.ts).

## Never

- Restarts a machine in response to a failed health check.
- Stops the machine or deletes it when server mode is disabled.

## Which switch wins?

A followed Machinefile takes precedence over the saved switch. Under `extensions`,
`servers: off` blocks enable. With `servers: on`, enable can replace the check
but disable refuses. Change the declaration in the file to change that choice.
Without a declaration or a saved choice, the switch is off.

## What does a check tell me?

`spwn servers list --on dev` can report `server: true` and `up: false` together.
The machine must answer a command before it can run its [probe](internal/domain/check.ts).
An HTTP or HTTPS URL or a host and port are checked **from that machine**.
Success says nothing about reachability from outside. Disabling keeps the saved check.

[Call specs](specs/servers/calls/) cover changing the switch and reading health.
[Page specs](specs/servers/page/) cover the representation of those states.
