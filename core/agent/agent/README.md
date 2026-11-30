# agent

The agents of a project, with their identity, their mind and their runs.

An agent is a folder of the project's `agents/`, holding its `agent.yaml`, its `SOUL.md` and its layers. Every read and write of it goes through the door, `core/engine/system`; `agents.start` puts an agent on a machine, and learns what it must of the machine from `machines.list`.

```sh
.artifacts/go/spwn agents create neo --team core
.artifacts/go/spwn agents start neo dev
```

## Read it in five minutes

1. `contract/agents.go`: the eight file calls and every way they fail; `contract/place.go`: the call that places one.
2. `internal/domain/agent.go`: the rules with nothing running: what a name is, what `agent.yaml` holds, what an edit may change, what a fork leaves behind, and the archive an agent travels in.
3. `internal/application/minds.go`: the agents kept as files through the door: an agent lands whole by one archive the door unpacks where nothing is, and is deleted by the door's discard; `agent.yaml` is read and written through its gateway, filled by `internal/infrastructure/manifest`, the one place of the brick that speaks YAML.
4. `internal/application/agents.go`: the fleet asked through `call.Ask`, translated, then the rule of where an agent works.
5. `composition.go`: `Compose` receives the calls the brick may ask, the project's folder and the door.
6. `specs/`: every declared outcome on a project of its own through the real door, and the attacks: a name that is not one name, a link at or under an agent, a hostile archive, two imports at once.

## Owns

- The agent, its files, and the rule of where one may work.
- The calls `agents.start`, `list`, `show`, `create`, `edit`, `delete`, `fork`, `export`, `import`, and every error code that starts with `agent.`.
- What a name is: lowercase ASCII letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. It is read by its letters before any file is opened, so a separator, a dot, a letter of another case or another script never reaches a folder.

## Never

- A file reached outside the door: no link is followed, a folder of another owner or open to others is refused, and an archive with a link, a device or a name that leaves it lands nothing.
- A file written over: an export never replaces what is at its name, an import never lands where something is.
- The state of a machine: `machines` owns it; this brick asks, and keeps no copy.
- Starting the machine for the person: the refusal names the repair, `machines start`, and stops.
- Being needed by a brick of `core/machine/`: the zones import downward only, and a rule refuses it.
- A message posted for an agent: `primitives/board`, which an agent uses like anyone.

## What is a seed here

- The project is the folder the engine was composed in; the user's own agents, those of no project, are not reached yet.
- An edit sets a field and never clears one: the core derives no empty flag from an absent one.
- `--from`, an agent the Library offers, is owed.
- The run half, `dream`, `sleep`, `stop`, `talk` and `logs`, is owed; a placement is answered and not kept.
