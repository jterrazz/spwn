---
name: agents
description: The agents of a project, with their identity, their mind and their runs.
---

# agents

The agents of a project, with their identity, their mind and their runs.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## agents place

Place an agent on a machine that is running.

```sh
spwn-next agents place ada dev
```

Usage: `spwn-next agents place <agent> <machine> [--json]`

- `<agent>`: the agent
- `<machine>`: the machine it will work on

When it fails:

- `agents.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `agents.machine-stopped` (refused, exit 2): the machine is not running, and an agent works only on a running machine. Repair: start it with `machines start <machine>`, then place the agent again.
- `agents.fleet-failed` (failed, exit 1): the fleet could not be read, so the machine could not be checked. Repair: check that `machines list` answers, then run it again.
