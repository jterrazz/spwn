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
A stopped machine has a state of its own. Check [overview specs](specs/overview/overview/)
when changing how it is shown.

## What does an unknown check mean?

A Machinefile expectation compares values. It cannot change a setting. With
the Library available, [validation](internal/application/check.ts) rejects a
missing or ambiguous check and a value the check cannot report. Only this
build or a bundled plugin can supply a command to read it.

A refusal can leave the result unknown. For example, the
[firewall reader](internal/application/reads/access.ts) does not ask for admin
rights to try again. [Checks](../checks/README.md) keeps the last observations.
[Expectation specs](specs/overview/expected/) and [firewall specs](specs/overview/firewall/)
exercise how an inherited file affects what the reader expects.
