---
name: automations
description: See what a machine runs with no window, and remove what should not.
---

# automations

See what a machine runs with no window, and remove what should not.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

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
- `automations.machine-off` (refused, exit 2): the machine is stopped, so none of its jobs could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## automations remove

Remove a job of a guest Mac's user: stop it, then delete its file.

```sh
spwn-next automations remove com.example.sync --on build --confirm com.example.sync
```

Usage: `spwn-next automations remove <label> [--on <machine>] [--plan] [--confirm <label>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<label>`: the label of the job, as automations list names it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<label>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `automations.not-yours` (refused, exit 2): no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it. Repair: read the label in `spwn automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library.
- `automations.spwns-own` (refused, exit 2): the job is Spwn's own, which Spwn starts and ends itself. Repair: quit Spwn to end it, or uninstall Spwn to remove it.
- `automations.outside` (refused, exit 2): the job's file is no plain file of one name right in the user's `~/Library/LaunchAgents`: a job of every user, from `/Library/LaunchAgents`, a file that is a link or in a linked folder, a file that gives another label or none Spwn can read, or no file at all; nothing was stopped or deleted. Repair: for a job of every user, run it yourself in a terminal: `sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`; a link, or a file that is not there, is yours to look at; on a guest, the job lives outside the user's folder, and its admin removes it on that machine, never by `sudo rm` from here.
- `automations.no-job-manager` (refused, exit 2): the machine has no `launchctl`: only a Mac's jobs are read yet. Repair: list the automations of a Mac.
- `automations.machine-off` (refused, exit 2): the machine is stopped, so none of its jobs could be read and nothing changed. Repair: start it with `spwn machines start <machine>`, then run it again.
- `automations.unreadable` (failed, exit 1): the job manager did not say its jobs as a Mac's says them. Repair: check that the machine is running, then run it again.
- `automations.not-removed` (failed, exit 1): the job manager did not take the job out, its file could not be deleted, or the file changed since it was read and was left. Repair: run it again; `spwn automations list` says whether the job is still there.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
