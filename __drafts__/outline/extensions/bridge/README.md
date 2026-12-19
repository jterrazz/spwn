# bridge

Show a service of the host inside the closed place an agent works in, as an ordinary command.

## Contract

- Owns: the crossing: which services of the host a machine is shown, the relay of each call to the host and of its answer back, and the supervision of a service, started, watched and started again.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `__legacy__/go/app/extensions.go` lists it.

Experimental: what it gives and how a service is declared may change.

An agent works in a closed place, and this is the one way a capability of the host enters it. The agent sees a command that exists, never an address: the command carries the request, and the host makes the call.

It needs the sign-ins `accounts` knows. The custody of secrets and cookies is not here, nor there: the vault of the core keeps them, on the host, and they never enter the place an agent works in. This extension asks for a sign-in when it relays a call, and holds none.

A service it shows is not written here either. Each one (a workspace of notes, a mailbox, a browser loaded with the cookies of the host) is a plugin of [the store](../../store/README.md), which declares it under the key `service` of its manifest: the cookies the host keeps for it, and the command the host starts it with.

Its space is `agent`: what it adds is something an agent can reach, even though the service runs on the host and its command on a machine. decided-by: chair, to confirm; the alternative is `machine`.

What it will give is `extension.go`, by name.
