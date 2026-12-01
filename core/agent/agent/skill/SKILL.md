---
name: agent
description: The agents of a project, with their identity, their mind and their runs.
---

# agent

The agents of a project, with their identity, their mind and their runs.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## agents start

Place an agent on a machine that is running.

```sh
spwn-next agents start ada dev
```

Usage: `spwn-next agents start <agent> <machine> [--json]`

- `<agent>`: the agent
- `<machine>`: the machine it will work on

When it fails:

- `agent.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `agent.machine-stopped` (refused, exit 2): the machine is not running, and an agent works only on a running machine. Repair: start it with `machines start <machine>`, then place the agent again.
- `agent.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## agents list

List the agents of this folder's project, or of the project named: name, team, the tool that runs each.

```sh
spwn-next agents list --project site
```

Usage: `spwn-next agents list [--project <project>] [--json]`

- `--project`: a project of projects list, whose agents are read in its folder; this folder's when absent

When it fails:

- `agent.unknown-project` (not-found, exit 2): no project of this folder has that name, so it has no agents to list. Repair: run `projects list` to read the names.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents show

Show one agent: its folder, what it is made of, its memory's layers.

```sh
spwn-next agents show neo
```

Usage: `spwn-next agents show <agent> [--json]`

- `<agent>`: the agent

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.not-found` (not-found, exit 2): this project has no agent of that name. Repair: run `agents list` to read the names.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents create

Create an agent with a blank memory, or from one the Library offers.

```sh
spwn-next agents create neo --team core
```

Usage: `spwn-next agents create <name> [--from <from>] [--team <team>] [--harness <harness>] [--json]`

- `<name>`: the new agent's name: lowercase letters, digits and dashes
- `--from`: start from a Library agent
- `--team`: its team
- `--harness`: the tool that runs it: claude-code or codex

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.exists` (refused, exit 2): something of that name is already in the project's agents, and it is left as it is. Repair: pick another name, or delete that agent first.
- `agent.not-offered` (not-found, exit 2): the Library offers no agent of that name. Repair: name an agent of the Library's `agents`, or create a blank one with no --from.
- `agent.unknown-harness` (refused, exit 2): the tool named is not one that runs an agent: claude-code or codex. Repair: name claude-code or codex.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents edit

Change an agent's team or the tool that runs it; an empty value clears the field.

```sh
spwn-next agents edit neo --harness codex
```

Usage: `spwn-next agents edit <agent> [--team <team>] [--harness <harness>] [--json]`

- `<agent>`: the agent
- `--team`: its team; an empty value clears it
- `--harness`: the tool that runs it: claude-code or codex; an empty value clears it

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.not-found` (not-found, exit 2): this project has no agent of that name. Repair: run `agents list` to read the names.
- `agent.nothing-asked` (refused, exit 2): the edit names nothing to change. Repair: name what changes with --team or --harness.
- `agent.unknown-harness` (refused, exit 2): the tool named is not one that runs an agent: claude-code or codex. Repair: name claude-code or codex.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents delete

Delete an agent and all of its memory, for good, after its name is typed.

```sh
spwn-next agents delete neo --confirm neo
```

Usage: `spwn-next agents delete <agent> [--confirm <agent>] [--json]`

- `<agent>`: the agent
- `--confirm`: type `<agent>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.not-found` (not-found, exit 2): this project has no agent of that name. Repair: run `agents list` to read the names.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents fork

Make a new agent with a copy of another's memory, its journal left behind.

```sh
spwn-next agents fork neo --as neo-2
```

Usage: `spwn-next agents fork <agent> [--as <as>] [--json]`

- `<agent>`: the agent to copy
- `--as`: the new agent's name

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.not-found` (not-found, exit 2): this project has no agent of that name. Repair: run `agents list` to read the names.
- `agent.exists` (refused, exit 2): something of that name is already in the project's agents, and it is left as it is. Repair: pick another name, or delete that agent first.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents export

Write an agent's memory as one archive file; never over an existing file.

```sh
spwn-next agents export neo --to /Users/me/Backups
```

Usage: `spwn-next agents export <agent> [--to <to>] [--json]`

- `<agent>`: the agent
- `--to`: the folder the archive goes in; the project's when absent

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.not-found` (not-found, exit 2): this project has no agent of that name. Repair: run `agents list` to read the names.
- `agent.archive-exists` (refused, exit 2): a file of the archive's name is already in that folder, and it is left as it is. Repair: move that file away, or export to another folder with --to.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## agents import

Make an agent from an archive written by `export`.

```sh
spwn-next agents import /Users/me/Backups/neo.tar.gz --as neo
```

Usage: `spwn-next agents import <archive> [--as <as>] [--json]`

- `<archive>`: the archive, as export wrote it
- `--as`: the agent's name; the archive's when absent

When it fails:

- `agent.bad-name` (refused, exit 2): the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`. Repair: name it like `neo` or `neo-2`.
- `agent.exists` (refused, exit 2): something of that name is already in the project's agents, and it is left as it is. Repair: pick another name, or delete that agent first.
- `agent.bad-archive` (refused, exit 2): the archive is no agent's: it holds a link, a device, a name that leaves it or no agent.yaml, or is past its bound, and nothing of it landed. Repair: export the agent again, and import that archive.
- `agent.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the agent's folder back as a plain folder of yours, then run it again.
- `agent.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.
