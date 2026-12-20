# automations

See what a machine runs with no window, and remove what should not.

## Owns

- [Listing and removal](contract/automations.ts) of jobs managed by launchd on a Mac.
- The [rules](internal/domain/automations.ts) that group jobs and the
  [application](internal/application/automations.ts) that checks a job before removal.

## Never

- Reports an unavailable job manager as an empty list.
- Removes a job by a label alone without checking the listing and the user's file.

## Which jobs appear?

`spwn automations list` expands failing and orphaned jobs. Use `--all` for
the individual jobs in the other groups. It needs `launchctl` on the target.
An unreadable job file alone does not establish that the program is missing.

## What does removal affect?

Type the label again with `--confirm`. The job must be listed for the user
and have a readable, plain, singly linked file directly under
`~/Library/LaunchAgents`. Spwn refuses its own jobs, symlinks, missing files
and jobs outside that scope. It does not ask for administrator rights.

The [removal](internal/application/automations.ts) requests `launchctl bootout`
in the user's domain before deleting the file. If file removal fails, the
job can be unloaded with its file still present.
Read [list specs](specs/automations/list/) and [removal specs](specs/automations/remove/)
together. A job that appears in the list can still be outside the user's control.
