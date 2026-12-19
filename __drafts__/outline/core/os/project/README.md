# project

The project an agent works in, its declaration at the root of a repository, read, checked and built.

```sh
.artifacts/go/spwn projects list                # this folder's project, and each one in a folder right under it
.artifacts/go/spwn projects create site         # a new folder ./site holding a project and its starter agent
.artifacts/go/spwn projects plan                # what the rules find, and what apply would add, overwrite and remove
.artifacts/go/spwn projects apply --yes         # each agent's files written into its run folder, then the record
.artifacts/go/spwn projects diff                # what is installed apart from what the project declares
```

## Read it in five minutes

1. `contract/projects.go`: six calls, their documents, the ten ways they fail. `apply` asks first; `create` and `apply` plan.
2. `internal/domain/project.go`: the rules of a declaration, the harnesses this build renders, the run folder of an agent, and the changes between what is rendered, what the record says and what is there.
3. `internal/application/projects.go`: a plan reads the file, the prompts, the record and each path it would change; an apply makes the plan true, in its order, and keeps the record last.
4. `internal/application/gateway/files.go`, `internal/infrastructure/files/`: every file is read and written through the door of `core/engine/system`, below the folder Spwn runs in alone; `spwn.yaml` is read as YAML, every key known.
5. `composition.go`: the brick answers on no machine, and is handed the door and the agents.
6. `__legacy__/go/core/os/project/specs/projects_test.go`: every declared outcome, then the stories of an apply, a file edited by hand, a tampered record and a new project.

## Contract

- Owns: the declaration of a project, the rules that check it, what it is built into for the runtime of an agent, and the kinds `project` and `tool` of the store.
- Imports: `core/kernel`, and `core/engine/system` through its contract.
- Imported by: a program, which composes it; no brick of a space below.
- For an extension: the runtime an agent thinks with, one per technology; no concept of the API holds it yet.

## Owns

- `spwn.yaml` at the root of a project: its `name` and the `harness` its agents think with; a key it does not know refuses the file, `agents` among them.
- Each agent's run folder, `.spwn/agents/<name>/`, which an apply alone writes from the agent's prompt. The agents it renders, counts and makes, with their prompts and the paths of their files, it is handed at the composition by `__legacy__/go/core/core.go`, which reads them through `core/agent/agent`: how the agents are laid out in a project is that brick's alone, and `I-13` refuses a file here that names it.
- The record of what apply wrote, `.spwn/applied.json`, read as untrusted: a path of it outside a run folder is never read nor removed.
- The calls `projects.*`, and every error code that starts with `project.`.

## Never

- An agent declared in `spwn.yaml`, or asked for: an agent is its own file, `core/agent/agent` owns it and asks this brick where its project is, never the reverse, and `I-13` refuses a need or an import of the Agent space here. Who wants a project's agents runs `agents list --project <name>`. `projects create` has its starter agent made by the agent brick's own creation, handed at the composition, and no call of this brick reads an agent's file.
- A file outside the folder Spwn runs in, or reached through a link: the door refuses it, and `__legacy__/go/core/specs/project_test.go` proves it on a real folder.
- A file of a run folder edited by hand lost without the word: an apply asks first, and its plan says which one changed by hand.
- An apply while the released Spwn still holds This Mac: its own apply keeps the same `.spwn/applied.json`, and a file it recorded would read as unchanged and be overwritten or removed without the word, so `projects apply` says it acts (`Acts`) and the core refuses it before this brick is asked (`extension.released`); its plan still answers.
- An agent's tools, skills, hooks or settings: the harness renders its prompt alone until the Agent space declares the rest.
- A sandbox declared in the project's file: settled when the sandbox brick is drawn.
- A prompt's `@` imports followed: a prompt is one file copied as written, so a relative import names a path from the run folder and reaches nothing there. No import graph is walked; `__legacy__/go/core/os/project/specs/projects_test.go` pins it.

It is a brick of the OS space, shown under Studio: a project puts machines, agents and primitives together, so the Agent space no longer holds it.

## What is a seed here

- An agent's file may name a `harness` of its own, and an apply renders every agent in its project's, since this brick reads no line of an agent's file: an agent's own harness is owed to the run half of agents, A-02.
- Two harnesses are rendered by the brick itself, `claude-code` into `CLAUDE.md` and `codex` into `AGENTS.md`; an extension gives one when the API holds the concept.
- `projects create --from` is not wired: the Library, `primitives/library`, holds the kind `project`, and no call of this brick reads it yet.
- `projects show` promises "its workflows" and shows none: owned by `core/os/workflow`, which does not live yet.
- `projects apply` promises "Asks before overwriting a file you edited by hand", yet asks before every apply: a declaration's confirmation reads its input alone, never the plan, so asking only on a hand edit is owned by `core/kernel/confirmation`.
