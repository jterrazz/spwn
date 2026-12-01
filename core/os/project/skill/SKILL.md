---
name: project
description: The project an agent works in, its declaration at the root of a repository, read, checked and built.
---

# project

The project an agent works in, its declaration at the root of a repository, read, checked and built.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## projects list

List the projects of your Studio: where each lives, how many agents, whether its files match what was applied.

```sh
spwn-next projects list
```

Usage: `spwn-next projects list [--json]`

When it fails:

- `project.bad-file` (refused, exit 2): spwn.yaml is not the declaration of a project. Repair: write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.

## projects show

Show a project, by default the one of this folder: its folder, its file, the harness of its agents.

```sh
spwn-next projects show
```

Usage: `spwn-next projects show [<project>] [--json]`

- `<project>`: a name of projects list; this folder's when absent

When it fails:

- `project.no-project` (not-found, exit 2): this folder holds no spwn.yaml. Repair: run it in the folder of a project, or make one with `spwn projects create <name>`.
- `project.unknown-project` (not-found, exit 2): no project of this folder has that name. Repair: run `spwn projects list` to read the names.
- `project.bad-file` (refused, exit 2): spwn.yaml is not the declaration of a project. Repair: write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.

## projects create

Create a new folder ./<name> holding a project: its file and a starter agent. Nothing is written outside the new folder.

```sh
spwn-next projects create site
```

Usage: `spwn-next projects create <name> [--harness <harness>] [--plan] [--json]`

- `<name>`: the folder's and the project's name
- `--harness`: the starter agent's tool; claude-code when absent
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `project.bad-name` (refused, exit 2): a project's name is lowercase letters, digits and dashes, a letter or a digit first. Repair: name it like `site` or `my-app`.
- `project.unknown-harness` (refused, exit 2): this build renders no agent for that harness. Repair: name claude-code or codex.
- `project.exists` (refused, exit 2): this folder already holds a name of the new project's, and nothing was written. Repair: name the project otherwise, or remove what is there.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.

## projects plan

Check this folder's project against its rules and say what apply would add, overwrite and remove. It changes nothing.

```sh
spwn-next projects plan --json
```

Usage: `spwn-next projects plan [--json]`

When it fails:

- `project.no-project` (not-found, exit 2): this folder holds no spwn.yaml. Repair: run it in the folder of a project, or make one with `spwn projects create <name>`.
- `project.bad-file` (refused, exit 2): spwn.yaml is not the declaration of a project. Repair: write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.

## projects apply

Make the plan true: write each agent's files into its run folder.

```sh
spwn-next projects apply --yes
```

Usage: `spwn-next projects apply [--plan] [--yes] [--json]`

- `--plan`: say the steps it would take and the files it would write, and change nothing.
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `project.no-project` (not-found, exit 2): this folder holds no spwn.yaml. Repair: run it in the folder of a project, or make one with `spwn projects create <name>`.
- `project.bad-file` (refused, exit 2): spwn.yaml is not the declaration of a project. Repair: write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.
- `project.invalid` (refused, exit 2): a rule of the project blocks it, so nothing was written. Repair: run `spwn projects plan` and repair each issue that blocks.
- `project.not-written` (failed, exit 1): a file of a run folder could not be written or removed; the changes before it were made, and the record says so. Repair: read the cause, repair it, then apply again.
- `project.not-recorded` (failed, exit 1): the run folders were written, and the record of what was written could not be; the record before stays whole. Repair: read the cause, repair it, then apply again: what is already there is no change.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## projects diff

List what is installed apart from what the project declares. It refuses nothing and changes nothing.

```sh
spwn-next projects diff
```

Usage: `spwn-next projects diff [--json]`

When it fails:

- `project.no-project` (not-found, exit 2): this folder holds no spwn.yaml. Repair: run it in the folder of a project, or make one with `spwn projects create <name>`.
- `project.bad-file` (refused, exit 2): spwn.yaml is not the declaration of a project. Repair: write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml.
- `project.unreadable` (refused, exit 2): the folder of the project does not give a file of the project. Repair: make every file of the project a plain file below its folder, with no link on its way.
