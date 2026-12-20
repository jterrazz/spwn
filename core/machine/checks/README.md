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
with [ADR-040](../../../docs/decisions/040-last-checks-are-refilled.md).
