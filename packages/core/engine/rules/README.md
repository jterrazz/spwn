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

All six start off. You can choose a listed rule by ID and set a fleet
hour locally. You cannot supply your own action. `rules.switches` and
the `fleet` entry of `rules.upkeep` survive a normal reset and the current
release steps. A fresh reset clears them. Only `old-benches` and `images`
carry the deletion warning in `spwn rules list`. Without a bare `--yes`,
enabling either stops with the warning and command before changing the
switch. Disabling **any** rule requires confirmation.

| Rule                       | When it matters                                                                                                                                     |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `difference`               | Reading needs can report a mismatch observed in a followed Machinefile.                                                                             |
| `disk`                     | Admission subtracts the requested GiB from free space on the home volume. A result below 15% of total capacity or unknown space can block creation. |
| `accounts`                 | Vault grant and delivery both check the throwaway mark, including at delivery under an earlier grant. A grant alone triggers no delivery.           |
| `security`                 | Upkeep uses DNF security updates or explicitly security-only unattended APT with the rights already available.                                      |
| `old-benches` and `images` | Host cleanup needs a complete inventory and a second check immediately before deletion.                                                             |

A throwaway that `old-benches` cannot prove Spwn made stays. The run then
fails as `rules.machine-unproved`, or as `rules.machine-not-ours` when a
different machine is known to have its name. Its line in the journal names
the first such machine and says how many more there are.

### Setting a rule for one machine

Use Rules in the desktop to select a local guest. Its difference reports,
security updates and vault restrictions follow the fleet until you choose
On or Off for that guest. Inherit restores the fleet setting. For example,
`spwn rules choose security --machine dev --choice off --yes` skips security
updates for dev. Read its choices with `spwn rules list --machine dev`.
The engine keeps each override with that creation and forgets it on deletion.

Disk admission, automatic bench deletion and automatic image deletion run
on the host. A guest cannot opt into them through inheritance. A host cleanup
you explicitly enabled can still affect that guest.

**Disk identities can be reused.** A replacement disk can match a previous record.
Leave automatic deletion off if anything else creates machines here.
[Check the switches and consent](../../../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own)
before enabling either rule.

## When can upkeep run?

- The [default](internal/application/rules.ts) is 03:00 local time. An inherited or direct
  `update-at` wins. Only an absent or null override uses the default. `never` skips the night. An invalid override stops
  the run before a claim.
- The window lasts five minutes. A window crossing midnight belongs to the scheduled date.
  For each creation and rule, `rules.nights` claims the local date atomically.
  Reopening or moving the clock to that date or earlier does not repeat it.
  A machine must get a turn during the window. A missed window need not run.
- A [normal reset](../memory/README.md#what-does-reset-erase) keeps the choices and hour but clears the schedule claims.
  [Claim specs](specs/rules/run/claims.test.ts) exercise repeat visits.

A [Machinefile night](../../machine/machinefile/README.md#when-is-a-file-followed)
updates and applies a followed file for one machine. Upkeep evaluates the enabled
rules. It can run at the fallback hour even without a Machinefile schedule.

### Does a run mean something changed?

The difference check uses `spwn machinefile list` rows when reading needs.
Only an observed mismatch raises this need. [Security upkeep](internal/application/security.ts)
runs on Linux. It can skip unsupported managers or unrecognised or mixed
APT origins without error. It asks for no extra privileges. A nonzero
exit from an attempted update fails that run.

[Run counts](internal/domain/policy.ts) group recorded evaluations and
failures by the UTC date of the last journal line for each rule. Repeated
admission checks count separately. A cleanup pass counts the host once,
even when it deletes nothing. A failed run can consume its claim. If a
journal write fails the error names the rule and omits the cause.
There is no rollback or automatic retry.

## Why was a guest left alone?

The host claims the night only while no act runs, then holds each image or
bench by itself while it checks and removes it. What an act holds is left to
the next night.
An incomplete inventory can block cleanup. The host checks machine
records, local guests and all image claims again before removal. A bench
needs a completed throwaway record, a unique stopped guest and matching
identity.

Both elapsed time since completion and time observed must exceed a day.
A restart resets the monotonic interval at the first new observation. An image claim can protect a name even before the
image is ready. A missing, ambiguous or mismatched guest can
[retire the completion evidence](../../machine/machine/internal/infrastructure/own/benches.ts).
Removal retires it before asking the hypervisor to delete. After an interruption,
inspect any remaining guest manually.

On the scheduled Sunday, only a [fetched system image](../../machine/image/internal/infrastructure/own/reclaim.ts)
from the built-in list with a matching stopped local guest can qualify.
A machine ID or image reference using that name excludes it. The rule
checks again and withdraws deletion authority before removing the guest.

[Guest identity](../../machine/hypervisor/internal/infrastructure/tart/identity.ts)
combines the digest of a random marker beside the guest configuration
with the device and inode of both guest folder and disk. Completion or
a successful fetch supplies the evidence. Migration adds none. Older
records lacking it require manual review. A failed identity check can
leave a guest behind and fail the rule after other deletions have run.
Neither a later inspection nor an interrupted removal supplies new
authority. Only a new completed creation or successful fetch can do that.

Read [the cleanup decision](../../../../docs/decisions/044-upkeep-rules.md) and
[run specs](specs/rules/run/) before changing these checks.
