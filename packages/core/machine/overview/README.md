# overview

One read of everything a machine needs from its owner.

## Owns

- [The full and brief reads](contract/overview.ts) used by the overview and menu bar.
- The [check expectations](internal/application/checks.ts) in a Machinefile and the
  [readers](internal/application/reads/) that compare actual values with them.

## Never

- Ranks needs a second time. [Findings](../../engine/findings/README.md) supplies their order.
- Applies a repair because a reader opened the overview.

## Where does a line come from?

[The overview](internal/application/overview.ts) combines needs with the lines pages
supply in declaration order. The brief read serves the lines on their own.
A stopped machine has none: no page is asked, so a load of when it ran is never shown.
Pages without a brief, or of an extension that is off, add no line. A failed brief leaves a
[screened error](internal/domain/line.ts). Unrecognized private text can
remain. A failed size or title lookup can leave those fields out.

The [page](internal/infrastructure/page/overview.ts) can combine reads
from several machines. The brief and full answers carry a saved verdict
from [checks](../checks/README.md) once the followed file expects a check.
[One rule](internal/domain/standing.ts) gives the row, the head and the
tiles the same answer:

| Badge     | When                                                       | Counted as  |
| --------- | ---------------------------------------------------------- | ----------- |
| Needs you | It has a need or a check that differs                      | Needing you |
| Not read  | No answer, or an expected check has no current observation | Not read    |
| Fine      | Every expected check passed within a day                   | Nothing     |
| No checks | It follows no file, or its file expects no check           | Nothing     |
| Stopped   | It is stopped, so nothing is read of it                    | Nothing     |

Check the [overview specs](specs/overview/overview/).

A need carries a flag indicating whether a fix is available. The Fix
button calls `spwn needs fix` by id. It cannot run an arbitrary command from
a report. Remote findings have no executable fix. A local permission
request may only open settings.

## What does an unknown check mean?

A Machinefile expectation compares values. It cannot change a setting. With
the Library available, [validation](internal/application/check.ts) rejects a
missing or ambiguous check, a check with no reader and a value the
check cannot report. Without the Library this validation can be skipped.
The nearest `checks` entry for each name wins across a chain. The key
plans no steps. A read can run a program as the user without a separate
plan or prompt. It does not request root.

### Which tool results count?

A plugin can name its own command only under `@spwn/<name>`. It cannot
replace a [built-in reader](internal/application/reads/registry.ts).
A command can name a clean executable path under `~/`. The reader
asks the target for its home and passes the arguments directly. It
rejects output over 64 KiB. An absent tool (exit 127), an inaccessible
tool (126) or a failed read cannot establish success. An explicit text
mismatch on another nonzero exit can still identify drift.

The reader tries each [declared value](../../../../docs/reference/plugin-manifest.md)
in order. A valid JSON object or array requires a successful exit and
an exact match on the complete parsed result. Object field order and
whitespace may vary. Other values, including literals such as `[OK]`,
match text anywhere in the output. The first match wins.

### Which Mac supplies the evidence?

Effective settings for `never-sleeps` and `restart-after-power-cut`
request read-only power checks. A mismatch suggests where to correct
it. Unavailable access leaves the check unknown. `checks.disk-encrypted`
requires a FileVault observation on This Mac or an explicit host
handle for a guest. Without it the prerequisite stays unresolved.
The separate `filevault` plugin reports only on its own machine.

Only `settings.firewall` supplies the firewall expectation. The
[firewall reader](internal/application/reads/access.ts) asks
`socketfilterfw --getglobalstate`. A refusal or unrecognized answer
leaves it unknown without an admin retry. [Checks](../checks/README.md)
can keep the last observations.
[Expectation specs](specs/overview/expected/) and [firewall specs](specs/overview/firewall/)
exercise how an inherited file affects what the reader expects.

## What counts as a difference?

[Rows](contract/rows.ts) cover apps named by the file or recorded by
Spwn, then the expected checks. A failed app read can produce one
unknown `plugins` row instead. A request for one check omits app rows.

- App states are `present`, `absent`, `changed`, `extra`, `outdated`
  and `unknown`. A prior installation can count as present. [Version
  checks](../plugin/internal/application/standing.ts) use existing
  manager lists for eligible completed records with a version.
  Missing or stale data can hide an update. A reported version that
  differs from the saved one can count as outdated even without a
  comparison of version order.
- A row also says what you deleted or changed by hand of what its plugin
  placed. That is yours, so it is no difference.
- Checks can be `as expected`, `needs a look` or `unknown`. Only a
  mismatch produces an `expected` finding with repair advice.
- The verdict counts differences and unread rows separately. Differences
  take precedence in the summary, then unread rows. `In order` requires
  at least one row and both counts to be zero. [Machinefile list](../machinefile/README.md)
  can add rows for other keys with work to do.
