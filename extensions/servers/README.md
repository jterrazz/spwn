# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

## Owns

- The [server switch and optional check](contract/servers.ts) for a machine.
- [Reading the server](internal/application/servers.ts) and
  [presenting the result](internal/application/page.ts).

## Never

- Restarts a machine in response to a failed health check.
- Stops the machine or deletes it when server mode is disabled.

## What does a check tell me?

The machine must answer a command before it can run its check.
The probe runs from that machine. Its result describes what the machine sees.
An unsuccessful probe is reported for the owner to inspect.

[Call specs](specs/servers/calls/) cover changing the switch and reading health.
[Page specs](specs/servers/page/) cover the representation of those states.
