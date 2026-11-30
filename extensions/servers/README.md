# servers

Make a machine a server: one that is kept, reached from outside and brought back when it stops.

It is the first extension that is on for some machines and off for the others: it is marked `Opt`, so a machine is a server only once it is turned on there. Being a server is the switch of this extension for that machine, which the engine keeps and reads in one order: the line `servers: on` or `off` under `extensions:` of the Machinefile the machine follows, then the switch turned in the engine's memory, then off. A machine is made permanent or thrown away by the core, and says nothing of a server: `machines create` has no `--server`.

```sh
.artifacts/go/spwn servers list --on mini-web
.artifacts/go/spwn servers list --all-machines
.artifacts/go/spwn servers enable --on mini-web --check https://web.example/health --confirm mini-web
.artifacts/go/spwn servers disable --on mini-web --yes
```

## Contract

- Owns: which machines are servers, the check Spwn asks of each, the keeping of each while the engine is open, and its uptime.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `app/extensions.go` lists it.

## Read it in five minutes

1. `extension.go`: the declaration: three calls, marked `Opt`, the key `server-check`, the job `keep`, the check `kept`, the page, and four histories.
2. `contract/servers.go`: the calls, their documents, each way they fail and its repair.
3. `internal/domain/check.go`: what a check is, an http or https URL or a host and a port, and the command that asks it, pure. `keeping.go`: when a server is tried again, and what a loop is. `uptime.go`: the marks of the uptime and what they tell.
4. `internal/application/servers.go`: one use case per call, each through the handle, then the job of a beat, the check and the key.
5. `page/servers.go`: the page, one table of the servers a machine answers.
6. `specs/servers_test.go` and `specs/keeping_test.go`: the conformance suite of the API, then every declared outcome and the keeping, on a machine of the kit; `specs/stories/` tells the commands over the built program.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- The calls `servers.list`, `servers.enable`, `servers.disable`, and every error code that starts with `servers.`. `servers list --all-machines` answers the servers of every machine of this Mac, in one list.
- The rule of the switch as a server sees it: an enable widens what the machine exposes, so it asks the machine's name typed again after `--confirm`; a disable asks yes, keeps the machine running, and deletes nothing, its check kept for the next enable. A file the machine follows that names the extension wins: an enable it says off and a disable it says on are refused with the line to write there, and nothing changes.
- The key `server-check` of a Machinefile, the check written as `--check` takes it (`server-check: https://web.example/health`): the check the file says wins over the one an enable kept, an enable that gives one there is refused, and a check that is none is refused at the plan. The key plans no step.
- The keeping, the job `keep`, at each beat of the engine's clock: a server that does not answer is started again through the handle (the grant `start-machine`), after 5 s, 10 s, 20 s, 40 s, then every 60 s; five tries in ten minutes are a loop, which the check `kept` finds, as it finds a server whose check does not answer. A server brought back within its waits is no finding. Only a machine the engine runs itself is ever started.
- The histories: `check`, its last word alone; `restarts`, the last twenty tries; `uptime`, a mark at the first beat and at each change, twenty incidents; `beat`, the last beat that read the server, which every reading of the uptime counts up to, never the clock.

## Never

- Running a command that changes a machine: a server is read by `true` and its check, and is started through the handle, which leaves a machine that runs as it is.
- Keeping a server while the engine is closed: there is no daemon and no launch agent; the keeping is the engine's beat, which runs only while the engine is open.
- Writing the Machinefile, or a switch but its own, through the handle.
- Acting on a check that does not answer: it is said and marked down, never a restart.
- Root: being a server needs none, so it declares no plan of `Admin`.

## What is a seed here

- A server starts with its Mac at the engine's first beat after the engine opens, so with the app that holds it, never before.
- The check is asked from the machine itself, by `curl` or `nc`, never from the Mac: a machine without the program answers silent.
- `--all-machines` answers for the machines of this Mac: the machines of a paired Mac are not asked yet.
- The page draws the servers one machine answers; the desktop draws it from the demo, and the adapter that asks the engine is S4-22b's.
- No story reaches a machine that follows a file, as the command line's README says, so `servers.declared` is told by the specs of the kit alone.
