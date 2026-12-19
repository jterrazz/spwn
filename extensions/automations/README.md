# automations

See what a machine runs with no window, and remove what should not.

## Owns

- [Listing and removal](contract/automations.ts) of jobs managed by launchd on a Mac.
- The [rules](internal/domain/automations.ts) that group jobs and the
  [application](internal/application/automations.ts) that checks a job before removal.

## Never

- Reports an unavailable job manager as an empty list.
- Removes a job by a label alone without checking the listing and the user's file.

## What does removal affect?

The command asks for the job label as confirmation.
It stops the user's job before deleting its file.
Read [list specs](specs/automations/list/) and [removal specs](specs/automations/remove/)
together. A job that appears in the list can still be outside the user's control.
