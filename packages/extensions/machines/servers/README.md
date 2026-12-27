# servers

Keep a machine running as a server, and check that it answers.

In this build, a server is started when Spwn opens and when it stops by itself, and its check is asked every minute.
Spwn must be open, and a server its owner stopped stays stopped. It is not exposed to others or kept from deletion.

A stopped throwaway can still qualify for [automatic deletion](../../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
To keep `dev`, run `spwn machines keep dev` and check its status.

## Owns

- The [server switch and optional check](contract/servers.ts) for a machine.
- [Reading the server](internal/application/servers.ts), [watching its check](internal/application/watched.ts)
  and [presenting the result](internal/application/page.ts).

## Never

- Restarts a machine in response to a failed health check.
- Stops the machine or deletes it when server mode is disabled.

## Is a server running, answering or kept?

These are three separate facts.

| Fact                             | Where to read it     | What the server mark changes |
| -------------------------------- | -------------------- | ---------------------------- |
| The machine runs                 | `spwn machines list` | It is started when it stops  |
| The machine and its check answer | `spwn servers list`  | The check is asked and shown |
| Its disk is kept from upkeep     | `spwn machines keep` | Nothing                      |

A throwaway marked as a server stays a throwaway: an upkeep rule can delete it
once it is stopped, until `spwn machines keep` keeps it.

## When does Spwn start it?

[The engine](../../../core/machine/machine/README.md#what-keeps-a-machine-running) looks
once a minute, and as it opens. It starts a server that is stopped when its
owner's last word was to run: a Start, a Restart, or an enable while it ran.
Stop, in the window or with `spwn machines stop`, is the word that keeps it
stopped, across restarts of Spwn and of the Mac. Spwn cannot tell a shutdown
from inside the machine from a crash, so it starts that machine again.

A server that does not stay up is tried at once, then after 1, 5, 15 and 30 minutes.
Its owner is then told once, and it is tried every hour. A choice made for every
machine marks servers but starts none: enable each one.
Spwn starts nothing while it is closed. To have servers back after the Mac
restarts, set Spwn to open at login.

## Which switch wins?

A followed Machinefile takes precedence over the saved switch. Under `extensions`,
`servers: off` blocks enable, and `servers: on` marks the machine and asks its check.
Without a declaration or a saved choice, the switch is off. There is no
server flag on `spwn machines create`. Neither command changes the Machinefile,
needs admin rights or runs a command to change the machine.

## Who can have a machine started?

Only a person's yes to `spwn servers enable`, for that one machine: enable asks for
`--confirm dev` for a machine named `dev`. It can be given on this Mac or on a Mac
paired with it. A Machinefile, a repository, a choice for every machine or a plain
`spwn extensions on` can mark the machine but never have it started. `spwn servers list` then
says `unapproved`. An agent needs your yes before it answers the question. Spwn
cannot tell its answer from yours when it uses your shell.

`spwn servers disable` takes the yes back, whatever the file says. It asks for a bare
`--yes`. When the file still says `on`, the answer says so, and the machine stays marked.
The yes also ends when Spwn sees `servers` off on the machine, at its look each minute,
and when the machine is deleted. Turning it on again needs a new yes.
A Machinefile turned `off` then `on` between two looks, or while Spwn is closed, is never seen off,
so the yes stays. To end it at once, run `spwn servers disable`.

`spwn servers disable --by-file` takes back the yes alone. When no Machinefile makes the machine
a server any more, it refuses and changes nothing. The window asks it that way, so a file that
changed under an open page never costs the machine its own switch.

## Which machines does the list cover?

`spwn servers list` reads every machine of this Mac at once, or the one `--on` names or
`spwn use` chose. Each has twelve seconds. A machine that cannot be read is a row that says
`unread` and why, and hides no other. The Servers page in the window is about one machine.

## What does a check tell me?

`spwn servers list --on dev` can report `server: true` and `up: false` together.
The machine must answer a command before it can run its [probe](internal/domain/check.ts).
An HTTP or HTTPS URL or a host and port are checked **from that machine**.
The probe runs the machine's own `/usr/bin/curl` or `/usr/bin/nc`, never one
you keep first on your `PATH`. It allows five seconds and follows no redirects.
A machine without that program answers `no-curl` or `no-nc`, never `silent`. Success says
nothing about reachability from outside. While the server runs the check is asked every minute, and three
such answers in a row are listed by `spwn needs list`, with the program to install when one is
missing. A silent check restarts nothing.
Give the check on enable. The Machinefile controls only the switch. Disabling keeps the
saved check, and so does a [normal reset](../../../core/engine/memory/README.md#what-does-reset-erase).

**Keep secrets out of the check URL.** The ordinary answer shows the path and
hides the query and fragment. The [history](internal/application/servers.ts)
stores the whole URL. A memory dump can contain it. The [probe](internal/domain/check.ts)
passes it whole to `curl`.

[Call specs](specs/servers/calls/) cover changing the switch and reading health.
[Page specs](specs/servers/page/) cover the representation of those states.
