# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

It is the first extension that is on for some machines and off for the others: it is marked `Opt`, so a machine is a server only once it is turned on there. Being a server is the switch of this extension for that machine, which the engine keeps and reads in one order: the line `servers: on` or `off` under `extensions:` of the Machinefile the machine follows, then the switch turned in the engine's memory, then off. A machine is made permanent or thrown away by the core, and says nothing of a server: `machines create` has no `--server`.

```sh
.artifacts/go/spwn servers list --on mini-web
.artifacts/go/spwn servers enable --on mini-web --check https://web.example/health --confirm mini-web
.artifacts/go/spwn servers disable --on mini-web --yes
```

## Contract

- Owns: which machines are servers, and the check Spwn asks of each.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `__legacy__/go/app/extensions.go` lists it.

## Read it in five minutes

1. `extension.go`: the declaration: three calls, marked `Opt`, and the history `check`.
2. `contract/servers.go`: the calls, their documents, each way they fail and its repair.
3. `internal/domain/check.go`: what a check is, an http or https URL or a host and a port, and the command that asks it, pure.
4. `internal/application/servers.go`: one use case per call, each through the handle: `TurnedOn` and `Turn` for the switch, `Run` for the reads.
5. `__legacy__/go/extensions/servers/specs/servers_test.go`: the conformance suite of the API, then every declared outcome, on a machine of the kit.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- The calls `servers.list`, `servers.enable`, `servers.disable`, and every error code that starts with `servers.`.
- The rule of the switch as a server sees it: an enable widens what the machine exposes, so it asks the machine's name typed again after `--confirm`; a disable asks yes, keeps the machine running, and deletes nothing, its check kept for the next enable. A file the machine follows that names the extension wins: an enable it says off and a disable it says on are refused with the line to write there, and nothing changes.
- The history `check`: the check of a server, its last word alone. Given again, it replaces the one kept.

## Never

- Running a command that changes a machine: a server is read by `true` and its check, and nothing else runs on it.
- Writing the Machinefile, or a switch but its own, through the handle.
- Acting on a check that does not answer: it is said, never a restart.
- Answering a check's query or its fragment: either may hold a secret, so every answer says a URL by its scheme, its host, its port and its path, while the history and the command that asks it keep it whole.
- Root: being a server needs none, so it declares no plan of `Admin`.

## What is a seed here

- A server is not yet started with its Mac nor brought back when it stops: no concept of the API lets an extension start a machine, so the switch is said and listed, and the engine's keeping of a server is owed. How long a server stayed up starts empty: no history of its uptime is kept yet.
- The check is asked from the machine itself, by `curl` or `nc`, never from the Mac: a machine without the program answers silent.
- The check is kept in a history, which a reset of the memory empties: the switch is kept, and the check is given again by the next enable. A Machinefile key for the check is owed.
- `servers list` answers for the machine `--on` names alone: the list of every machine waits for `--all-machines`, which the command line does not fan out yet.
- No page: the Servers page waits for its design.
