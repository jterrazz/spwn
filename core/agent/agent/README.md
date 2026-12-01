# agent

The agents of a project, with their identity, their mind and their runs.

An agent is laid as the Library lays a kind: its file `agents/<name>.yaml`, which opens with `kind: agent` and says its `summary`, and the folder beside it, `agents/<name>/`, holding its `SOUL.md` and its layers. Every read and write of it goes through the door, `core/engine/system`; `agents.start` puts an agent on a machine, and learns what it must of the machine from `machines.list`.

```sh
.artifacts/go/spwn agents create neo --team core
.artifacts/go/spwn agents start neo dev
```

## Read it in five minutes

1. `contract/agents.go`: the eight file calls and every way they fail; `contract/place.go`: the call that places one.
2. `internal/domain/agent.go`: the rules with nothing running: what a name is, what an agent's file holds, what an edit may change or clear, what a fork and an agent of the Library leave behind, and the archive an agent travels in.
3. `internal/application/minds.go`: the agents kept as files through the door: an agent lands whole by one archive the door unpacks where nothing is, and is deleted by the door's discard; its file is read and written through its gateway, filled by `internal/infrastructure/manifest`, the one place of the brick that speaks YAML.
4. `internal/application/agents.go`: the fleet asked through `call.Ask`, translated, then the rule of where an agent works.
5. `composition.go`: `Compose` receives the calls the brick may ask, the folder the Library keeps your own files in, the door, the Library's read and `Whose`, which says the project the folder is, or the folder of a project by its name.
6. `specs/`: every declared outcome on a project of its own through the real door, and the attacks: a name that is not one name, a link at or under an agent, a hostile archive, two imports at once.

## Owns

- The agent, its files, and the rule of where one may work.
- The calls `agents.start`, `list`, `show`, `create`, `edit`, `delete`, `fork`, `export`, `import`, and every error code that starts with `agent.`.
- What a name is: lowercase ASCII letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. It is read by its letters before any file is opened, so a separator, a dot, a letter of another case or another script never reaches a folder.
- Where an agent lives: in the folder the Library keeps your own files in, the one `library new` writes to. Whose it is comes from `projects.show`: inside a project the agents are the project's and `agents.list` names it; outside one they are your own Library's, and it names none.
- The declaration of an agent: its file is the one place an agent is said, and `spwn.yaml` names none. A project's agents are read with `agents.list --project <name>`, in the folder `projects.show` gives for that name; the asking goes from this brick to the project's, never back.
- An edit: a field given changes, a field given empty is cleared, a field not given is kept, by a flag the call holds as a pointer.
- `--from`: an agent the Library offers, named as the Library names a file (bare for yours, `@spwn/<name>`, `@<source>/<name>`), read through the Library's one read of an entry, `library.Files`, which the program hands; the new agent takes all of it but its journal.

## Never

- A file reached outside the door: no link is followed, a folder of another owner or open to others is refused, and an archive with a link, a device or a name that leaves it lands nothing.
- A file written over: an export never replaces what is at its name, an import never lands where something is.
- The state of a machine: `machines` owns it; this brick asks, and keeps no copy.
- Starting the machine for the person: the refusal names the repair, `machines start`, and stops.
- An agent placed on a machine the released Spwn still holds, This Mac or one it runs: `agents start` says it acts (`Acts`), so the core refuses it there before this brick is asked (`extension.released`), a workflow's run among those that ask.
- Being needed by a brick of `core/machine/`: the zones import downward only, and a rule refuses it.
- A message posted for an agent: `primitives/board`, which an agent uses like anyone.

## What is a seed here

- No agent ships with Spwn yet: `store/agents/` holds none, so `@spwn/<name>` offers nothing.
- The run half is owed. `start` as the target words it (several agents, `--sandbox`, `--task`), `stop` and `talk` are A-02's; `dream`, `sleep` and `logs` wait with them; a placement is answered and not kept. Until then `agents.list` names no run and no machine, and `agents.show` no journal entry.
