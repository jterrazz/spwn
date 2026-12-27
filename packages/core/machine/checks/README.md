# checks

The last checks of each machine, read on demand.

## Owns

- The [run and list calls](contract/checks.ts). A run reads current values.
  Listing returns matching observations without running checks.
- [Expectations](internal/application/expectations.ts) resolved against the followed file.
- The refillable `checks.last` record for a machine creation, including the file
  and a UTC observation time for each check.

## Never

- Reuses a result just because a new machine has the old machine's name.
- Gives untouched rows the time of a partial run.

## Why is a result missing?

`spwn checks run --on dev --only filevault` refreshes that one check if
the machine expects it. An unexpected name gives `checks.no-check`.
Omit `--only` to run all expected checks. If the file cannot be resolved,
the list can show no rows for that machine.

Changing the file or an expected value invalidates the corresponding observation.
A full run drops retired checks. A partial run replaces the requested row and
retains still-valid dates. A normal reset empties the observations.
Compare [run specs](specs/checks/run/) and [stored results](specs/checks/kept/)
with [ADR-040](../../../../docs/decisions/040-last-checks-are-refilled.md).

The [need of this brick](composition.ts) saves what it reads in the same
record, so the list and your needs say the same thing. An open window reads
the list again after a run, or a change to the Machinefile or the settings.

## Which time should I read?

`spwn checks list` reports saved results on this device. The top-level
`at` dates the listing. Each machine's `at` dates its saved run.
Look up `observed` by item name for the UTC time of that row. No
machine time and no rows means no observation to show.

[Overview](../overview/internal/application/checks.ts) reads the checks
as the user and supplies the rows and verdict. A check should make no
change or ask for admin access. A listing resolves inherited checks
and uses the effective `settings.firewall` for the firewall. It runs
no check. A different followed file hides the old results, even if it
expects the same values. Only rows with matching expected values count.
A full run replaces the saved set. For a partial run, Spwn reads the
declarations again after the guest answers and checks both the saved
rows and the new result against them. Restoring a declaration later
cannot bring a discarded observation back.

A saved verdict requires a current observation of every expected check.
An observation is stale after 24 hours, when its time is missing or
invalid, or when it is dated in the future. A partial run dates only
the checks it read. Counts still refer to the rows shown. An empty
list, a missing file and an unreadable declaration supply no pass.
