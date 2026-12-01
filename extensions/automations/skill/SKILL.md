---
name: automations
description: See what a machine runs with no window, and remove what should not.
---

# automations

See what a machine runs with no window, and remove what should not.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## automations list

List the jobs that run by themselves on a machine: failing first, then orphans, then Spwn's own, known apps', unknown.

```sh
spwn-next automations list this-mac --all
```

Usage: `spwn-next automations list [--on <machine>] [--all] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all`: unfold every group

When it fails:

- `automations.no-job-manager` (refused, exit 2): the machine has no `launchctl`: only a Mac's jobs are read yet. Repair: list the automations of a Mac.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## automations remove

Remove a job of the machine's user: stop it, then delete its file.

```sh
spwn-next automations remove this-mac com.example.sync --confirm com.example.sync
```

Usage: `spwn-next automations remove <label> [--on <machine>] [--confirm <label>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<label>`: the label of the job, as automations list names it
- `--confirm`: type `<label>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `automations.not-yours` (refused, exit 2): no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it. Repair: read the label in `automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library.
- `automations.spwns-own` (refused, exit 2): the job is Spwn's own, which Spwn starts and ends itself. Repair: quit Spwn to end it, or uninstall Spwn to remove it.
- `automations.released` (refused, exit 2): the job is still run by the released Spwn. Repair: end or remove it from the released Spwn, which runs it until Spwn Next replaces it on this Mac.
- `automations.outside` (refused, exit 2): the job's file is no plain file of one name right in the user's `~/Library/LaunchAgents`: a job of every user, from `/Library/LaunchAgents`, a file that is a link or in a linked folder, or no file at all; nothing was stopped or deleted. Repair: for a job of every user, run it yourself in a terminal: `sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`; a link, or a file that is not there, is yours to look at; on a guest, the job lives outside the user's folder, and its admin removes it on that machine, never by `sudo rm` from here.
- `automations.no-job-manager` (refused, exit 2): the machine has no `launchctl`: only a Mac's jobs are read yet. Repair: list the automations of a Mac.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `automations.not-removed` (failed, exit 1): the job manager did not take the job out, or its file could not be deleted. Repair: run it again; `automations list` says whether the job is still there.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
