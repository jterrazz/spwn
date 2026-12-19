# ADR-040: Last checks are refilled

**Status:** Accepted
**Date:** 2026-12-16

The owner accepted this decision on 2026-12-19.

> Accepter — sans remarque

## Context

Health needs the last observations even when a machine is asleep. A new machine can reuse an old name. Checking one item tells us nothing about the age of its neighbours.

## Decision

Declare `checks.last` refillable and key each record by machine creation. A run can reconstruct every observation. Reset empties these records and leaves the kept memory stamp alone.

Keep the Machinefile name and UTC observation times alongside the overview rows. Publish each time under its check name in `observed`. The effective declaration of a check is its name and expected value. Resolve inherited `checks` by leaf and take the firewall expectation only from the effective `settings.firewall`. Compare those values with the overview row's `item` and `want` on each listing and partial run. A partial run discards removed and changed observations and replaces the requested row in one atomic amendment. Unchanged rows retain their dates. An undeclared name refuses with `checks.no-check` and leaves the last result intact.

## Consequences

Health reads one list per device. A machine without a result for the followed file has no run time. A listing reads declarations without running checks or writing results. If the file cannot be resolved, the listing shows no observations for it. Changing a declaration back before another run can reveal the original observation with its original date. After a partial run discards a row, restoring the declaration alone cannot restore the observation. The verdict counts only the rows shown. A full run reads every current expectation.
