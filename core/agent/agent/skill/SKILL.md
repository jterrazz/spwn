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
