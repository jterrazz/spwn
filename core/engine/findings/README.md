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

A dismissal applies to the same reporter, machine, check and message.
A change to the message can bring the finding back. A rename carries matching
dismissals forward. Use `spwn needs list --all` to include dismissed findings.

Successful deletion cleanup drops this Mac's dismissals for the unused machine id.
Deletion can still succeed with a “some of its records kept” warning.
[Cleanup](../../kernel/record/forgotten.ts) also skips an id already in use again.
An old dismissal can then hide a matching finding. Check the [grants for the id](../vault/README.md#before-reusing-a-machine-id)
as well.
Check [forgotten machines](specs/findings/forgotten/) and [clearing a need](specs/findings/clear/).

A guest known to be stopped is skipped. When a check throws, it becomes
a finding of its own. Other checks can still report their results.
[Permission findings](internal/application/permitted.ts) distinguish a required
permission refused from one never requested. A permission marked `not-read`
does not raise a need. Failure to read the whole list does.
