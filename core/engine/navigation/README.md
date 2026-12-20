# navigation

The tree of each space and of each machine, and the read of one page, built from what every part gave.

## Owns

- [Trees](internal/application/tree.ts) built from entries the program supplies.
- [Page lookup](internal/application/navigation.ts) and the read of a page for a
  machine or across machines.
- [Refusal responses](internal/application/refused.ts) when the fleet cannot be read,
  including a check on any proposed remedy.

## Never

- Imports a component or chooses how a face draws a page.
- Hardcodes a particular extension's pages into a machine tree.

## Why does a page appear in one place and not another?

Read the [machine home](internal/application/home.ts) and
[across-machine view](internal/application/across.ts) with the
[tree](specs/navigation/trees/) and [page](specs/navigation/read/) specs.
[`pages.read`](contract/navigation.ts) returns a snapshot. Read it again after
a change. A missing page or machine can yield `absent`. A fleet that could not
be listed or a part that refused its read can yield `unread`. Preserve the reason
and any [remedy](specs/navigation/remedy/). An invalid document fails the call.
