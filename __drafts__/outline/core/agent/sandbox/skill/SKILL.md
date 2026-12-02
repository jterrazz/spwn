---
name: sandbox
description: The closed place agents work in together, kept as a file of the project: made, renamed, read and removed.
---

# sandbox

The closed place agents work in together, kept as a file of the project: made, renamed, read and removed.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## sandboxes list

List the sandboxes of this project (or your own outside one) on a machine: the agents in each, and whether it runs.

```sh
spwn-next sandboxes list --on build
```

Usage: `spwn-next sandboxes list [--on <machine>] [--json]`

- `--on`: the machine whose sandboxes are listed; This Mac, or the one spwn use chose, when it is left out

When it fails:

- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## sandboxes show

Show one sandbox: its agents and the one that leads, the folders it shares, whether it runs.

```sh
spwn-next sandboxes show lab --on build
```

Usage: `spwn-next sandboxes show <sandbox> [--on <machine>] [--json]`

- `--on`: the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out
- `<sandbox>`: the sandbox

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.not-found` (not-found, exit 2): this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine. Repair: run `sandboxes list` with the same `--on` to read the names.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## sandboxes create

Make a sandbox's file on a machine, with the agents it holds and the folders it shares, and print its path.

```sh
spwn-next sandboxes create lab --agent neo --agent trinity --workspace data=/srv/data:ro --on build
```

Usage: `spwn-next sandboxes create <name> [--on <machine>] [--agent <agent>]... [--workspace <workspace>]... [--json]`

- `--on`: the machine the sandbox is made on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the new sandbox's name: lowercase letters, digits and dashes
- `--agent`: an agent to put in it, once per agent; the first one leads
- `--workspace`: a folder of the machine it shares, once per folder: path, name=path or name=path:ro

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.exists` (refused, exit 2): something of that name is already in the project's sandboxes, and it is left as it is. Repair: pick another name, or delete that sandbox first.
- `sandbox.no-agent` (not-found, exit 2): an agent named for the sandbox is no agent of this project. Repair: make it first with `agents create <name>`, or run `agents list` to read the names.
- `sandbox.bad-workspace` (refused, exit 2): a shared folder is not an absolute clean path, optionally named by name= and read only by :ro. Repair: give each as /path, name=/path or name=/path:ro.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## sandboxes enter

Open a terminal session inside a sandbox that runs.

```sh
spwn-next sandboxes enter lab --on build
```

Usage: `spwn-next sandboxes enter <sandbox> [--on <machine>] [--json]`

- `--on`: the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out
- `<sandbox>`: the sandbox

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.not-found` (not-found, exit 2): this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine. Repair: run `sandboxes list` with the same `--on` to read the names.
- `sandbox.not-running` (refused, exit 2): the sandbox does not run: no agent was started in it. Repair: start its agents in it with `agents start <agent> --sandbox <sandbox>`.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## sandboxes logs

Print what happened in a sandbox that runs, event by event, oldest first, and the events next while it follows.

```sh
spwn-next sandboxes logs lab --lines 20 --on build
```

Usage: `spwn-next sandboxes logs <sandbox> [--on <machine>] [--lines|-n <lines>] [--follow|-f] [--json]`

- `--on`: the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out
- `<sandbox>`: the sandbox
- `--lines`, `-n`: how many events from the end, 50 when not given; 0 is every event
- `--follow`, `-f`: keep printing new events until Ctrl-C

When it follows, it keeps answering, each new part as it comes, until it is interrupted.

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.bad-lines` (refused, exit 2): the number of events is not a whole number from 0. Repair: give --lines a whole number, 0 for every event.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.not-found` (not-found, exit 2): this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine. Repair: run `sandboxes list` with the same `--on` to read the names.
- `sandbox.not-running` (refused, exit 2): the sandbox does not run: no agent was started in it. Repair: start its agents in it with `agents start <agent> --sandbox <sandbox>`.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## sandboxes edit

Rename a sandbox: its file is written under the new name, then the old one is removed.

```sh
spwn-next sandboxes edit lab --name research --on build
```

Usage: `spwn-next sandboxes edit <sandbox> [--on <machine>] [--name <name>] [--json]`

- `--on`: the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out
- `<sandbox>`: the sandbox
- `--name`: its new name

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.not-found` (not-found, exit 2): this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine. Repair: run `sandboxes list` with the same `--on` to read the names.
- `sandbox.exists` (refused, exit 2): something of that name is already in the project's sandboxes, and it is left as it is. Repair: pick another name, or delete that sandbox first.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## sandboxes delete

Delete a sandbox's file, for good, after its name is typed. The agents' memory stays: only the place goes.

```sh
spwn-next sandboxes delete lab --confirm lab --on build
```

Usage: `spwn-next sandboxes delete <sandbox> [--on <machine>] [--confirm <sandbox>] [--json]`

- `--on`: the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out
- `<sandbox>`: the sandbox
- `--confirm`: type `<sandbox>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `sandbox.bad-name` (refused, exit 2): the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`. Repair: name it like `lab` or `research`.
- `sandbox.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `sandbox.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
- `sandbox.not-found` (not-found, exit 2): this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine. Repair: run `sandboxes list` with the same `--on` to read the names.
- `sandbox.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the sandboxes folder back as a plain folder of yours, then run it again.
- `sandbox.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.
