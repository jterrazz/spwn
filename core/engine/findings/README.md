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
An action whose journal line may be missing is a [need of This Mac](internal/application/unwritten.ts)
held in memory alone. It says how the action ended and never offers to run
it again. A peer is not told.
[Permission findings](internal/application/permitted.ts) distinguish a required
permission refused from one never requested. A permission marked `not-read`
does not raise a need. Failure to read the whole list does.

## What does a dismissal hide?

`findings.cleared` keeps one row per ID through a restart and normal reset.
The eight-character ID can collide. Even a remote report can share an ID
with a local need. A [clear](internal/application/cleared.ts) must record
the reporter, machine, check and message. A damaged or incomplete record
cannot hide a need. `show`, `fix` and `clear` refuse a shared ID with
`findings.ambiguous`, including when a match has been dismissed. Check
the full list. A dismissal here changes nothing on a peer.

[Listing](internal/application/findings.ts) judges each need from the
[last answer of its check](internal/application/judging.ts), so it runs no
program in a guest once that answer is known. An old answer is read again
behind the list, and one failure changes nothing. Past
[twelve minutes](../facts/README.md) the list waits for the new read. If that
fails, the need says `not checked since`, the date and why. The list has the
date of its oldest answer. A machine made again starts with no answer.
A check that keeps no answer is read each time. A
failure to list machines can fail the request. `bad` ranks ahead of `warn`,
then readable findings ahead of unread ones and local ahead of remote for
ties. Counts are per local machine and exclude dismissed needs even with
`--all`.

## Which repairs can run?

- A check reports a warning and repair instructions. Carry out that repair
  by hand. Checks run as readings and a silent guest agent can refuse them.
- A required permission refused ranks `bad` and one never requested ranks
  `warn`. Optional, granted and unread permissions raise no individual need.
  The desktop reports [Local Network](../permissions/README.md) as granted
  or unread, so a failed probe alone raises none.
- Only a local need carrying `permissions.ask` qualifies for `spwn needs fix`.
  Asking can open settings without granting anything. A remote report has
  no executable fix. Both the plan and the action refuse it with `findings.far`.
  Only `spwn needs list` and `spwn needs show` are eligible over a link.

## What can a peer report?

The app does not open or dial the [device transport](../link/README.md).
When a link does supply reports, each belongs to the reporting Mac, even
if it says This Mac or names a guest also known here. Text loses controls
and line breaks. Invalid machine names and names of other known Macs,
including paired Macs never dialed, are dropped and counted in one warning
per reporter. An unreadable book raises a local need and can leave paired
names unknown. A failed remote read raises a need for that Mac. A peer
asking us gets no third-party reports or device attempt records.

A valid frame naming a known local-only call can raise one `bad` need per
paired device on This Mac. It shows the current name and count without the
sent command, path or a runnable fix. An unknown call or malformed frame
does not count. [Attempts](internal/application/tried.ts) persist under
the fingerprint in `findings.tried` through restart and normal reset.
Forgetting hides the count. Pairing the same key again can reveal it.
A different key using that name inherits nothing. An increased count
can bring back a dismissed warning. The count stops at 18 nines.
A failed write loses the increment. The call stays refused.
