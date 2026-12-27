# automations

See what runs on a Mac with no window, and remove it from a guest Mac.

In this build, This Mac can list jobs but cannot verify orphans or remove jobs. Verification and removal need a target with both `launchctl` and the required file operations.

## Owns

- [Listing and removal](contract/automations.ts) of jobs managed by launchd on a Mac.
- The [rules](internal/domain/automations.ts) that group jobs and the
  [application](internal/application/automations.ts) that checks a job before removal.

## Never

- Reports an unavailable job manager as an empty list.
- Removes a job by a label alone without checking the listing and the user's file.

## Which jobs appear?

`spwn automations list` expands failing and orphaned jobs. Use `--all` for
the individual jobs in the other groups. The [group order](internal/domain/automations.ts)
is failing, orphaned, Spwn's own, known and unknown. A known app is a match
against a short list of label prefixes. The [own-job check](internal/domain/automations.ts)
uses a case-sensitive `sh.spwn.` prefix. The list needs `launchctl` on the target.
On This Mac the [engine](../../../core/engine/engine/internal/application/handle.ts)
provides none of the file operations this extension needs. An apparent orphan
can be `unknown`. An unreadable job file does not establish that the program
is missing.

## What does removal affect?

On This Mac even a confirmed removal can fail with `automations.outside`
caused by `system.no-door` before `bootout` runs. The following sequence
requires both `launchctl` and access to read, check and remove files on the target.

The question carries a mark of the job it is about. If another file has the label
when you answer, nothing stops and you are asked again about that one. A script's
`--confirm` carries no mark and removes the job that is there.

Type the label again with `--confirm`. The job must be listed for the user
and have a readable, plain, singly linked file directly under
`~/Library/LaunchAgents`, and that file must give the same label. Spwn
refuses its own jobs, symlinks, missing files, the file of another job
and jobs outside that scope. It does not ask for administrator rights.

The [removal](internal/application/automations.ts) requests `launchctl bootout`
in the user's domain before deleting the file. A file that changed since
it was read is left. If file removal fails, the
job can be unloaded with its file still present.
Read [list specs](specs/automations/list/) and [removal specs](specs/automations/remove/)
together. The [test setup](specs/automations/__setup__/ground.ts) uses a
model job manager and a temporary home. Its file access differs from
This Mac's. A job in the list can still be outside the user's control.
