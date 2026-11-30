---
name: automations
description: See what a machine runs with no window, and remove what should not.
---

# automations

See what a machine runs with no window, and remove what should not.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## automations list

List the jobs that run by themselves on a machine: failing first, then Spwn's own, then the rest.

```sh
spwn-next automations list this-mac
```

Usage: `spwn-next automations list <machine> [--all] [--json]`

- `<machine>`: the machine
- `--all`: unfold every group

When it fails:

- `automations.no-job-manager` (refused, exit 2): the machine has no `launchctl`: only a Mac's jobs are read yet. Repair: list the automations of a Mac.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## automations remove

Remove a job of the machine's user: stop it, then delete its file.

```sh
spwn-next automations remove this-mac com.example.sync --yes
```

Usage: `spwn-next automations remove <machine> <label> [--yes] [--json]`

- `<machine>`: the machine
- `<label>`: the label of the job, as automations list names it
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `automations.not-yours` (refused, exit 2): no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it. Repair: read the label in `automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library.
- `automations.spwns-own` (refused, exit 2): the job is Spwn's own, which Spwn starts and ends itself. Repair: quit Spwn to end it, or uninstall Spwn to remove it.
- `automations.no-job-manager` (refused, exit 2): the machine has no `launchctl`: only a Mac's jobs are read yet. Repair: list the automations of a Mac.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `automations.not-removed` (failed, exit 1): the job manager did not take the job out, or its file could not be deleted. Repair: run it again; `automations list` says whether the job is still there.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
