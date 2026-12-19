# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

## Owns

- [Needs](internal/application/findings.ts) collected from checks and permissions,
  [ranked](internal/domain/rank.ts) for the reader.
- [Identity](internal/application/identity.ts) and [clears](internal/application/cleared.ts)
  for needs the owner has dismissed on this Mac.

## Never

- Treats a local dismissal as a repair on the affected machine.
- Hides a finding on the strength of a clear it cannot read.

## Why did a need come back?

A clear applies to the finding it identifies. A rename carries the matching clears
forward. Deleting a machine drops its clears so another machine cannot inherit them.
Check [forgotten machines](specs/findings/forgotten/) and [clearing a need](specs/findings/clear/).

[Permission findings](internal/application/permitted.ts) distinguish a refusal from
a permission that has never been requested. An unreadable list is itself a problem.
