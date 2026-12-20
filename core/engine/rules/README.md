# rules

The rules the owner enables and the local hour for upkeep.

## Owns

- The [catalogue](contract/rules.ts), each opt-in choice and the fleet's local upkeep time.
- The [schedule](internal/application/window.ts), the work selected for each target
  and the admission checks that apply before a change.

## Never

- Takes an instruction in a Machinefile as permission to delete.
- Accepts a remote change to the switches or upkeep time.

## What can a rule do?

| Rule                       | When it matters                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `difference`               | Reading needs can report a mismatch observed in a followed Machinefile.                                        |
| `disk`                     | Admission checks projected free space against 15% of capacity.                                                 |
| `accounts`                 | Grant and delivery both check the throwaway mark, including for an existing grant.                             |
| `security`                 | Upkeep uses DNF security updates or explicitly security-only unattended APT with the rights already available. |
| `old-benches` and `images` | Host cleanup needs a complete inventory and a second check immediately before deletion.                        |

**Disk identities can be reused.** A replacement disk can match a previous record.
Leave automatic deletion off if anything else creates machines here.
[Check the switches and consent](../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own)
before enabling either rule.

## When can upkeep run?

- The [default](internal/application/rules.ts) is 03:00 local time. A machine's
  `update-at` can override it. `never` skips the night. An invalid override stops
  the run before a claim.
- The window lasts five minutes. A window crossing midnight belongs to the scheduled date.
  The latest claimed date for the creation and rule prevents replay after a clock correction.
- A [normal reset](../memory/README.md#what-does-reset-erase) keeps the choices and hour but clears the schedule claims.
  [Claim specs](specs/rules/run/claims.test.ts) exercise repeat visits.

A [Machinefile night](../../machine/machinefile/README.md#when-is-a-file-followed)
updates and applies a followed file for one machine. Upkeep evaluates the enabled
rules. It can run at the fallback hour even without a Machinefile schedule.

[Run counts](internal/domain/policy.ts) use the latest UTC date recorded
for each rule. Repeated evaluations of one machine count separately.
A failed run can consume its claim. A failed journal write reports an error
without undoing the work or scheduling an automatic retry.

## Why was a guest left alone?

A bench needs a completed throwaway record, a unique stopped guest and matching identity.
Both elapsed time since completion and time observed must exceed a day.
A restart loses the observation. An image claim can protect a name even before the
image is ready. A missing, ambiguous or mismatched guest can
[retire the completion evidence](../../machine/machine/internal/infrastructure/own/benches.ts).
Removal retires it before asking the hypervisor to delete. After an interruption,
inspect any remaining guest manually.

Read [the cleanup decision](../../../docs/decisions/044-upkeep-rules.md) and
[run specs](specs/rules/run/) before changing these checks.
