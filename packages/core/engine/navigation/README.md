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

## Which entries open?

Use the [names](internal/domain/name.ts) returned by the tree. Agent and
OS have empty trees and [desktop placeholders](../../../../apps/desktop/src/infrastructure/inbound/window/shell/space.tsx).
Only Machine pages enter this list. An entry can be present without a
readable document.

- A space list opens once at `machine/<id>`. An extension can supply a
  view across machines. Otherwise the engine can list the machines where
  the extension has a page. An outline or a list with no reader can be
  `absent`. A code view alone supplies no block document.
- `machine/<machine>` needs a listed machine and a supplied home reader.
  A matching space page takes precedence. Home comes before core pages,
  then active extension pages in their declared order. Each page supplies
  its icon. A machine gets the flat Mac mark only when supplied as always
  present. Other entries get nested coloured dots. Pairing alone gives no
  Mac mark.
- `machine/<machine>/<id>` addresses a page on one machine.
  `spwn pages read` accepts `--span` and `--scope`. **An unknown or inactive
  scope on a page that reads across machines can select all active
  machines.** The call takes no tab, search or expansion state.

## What if a read fails?

`spwn navigation read` is also a snapshot. It can wait on checks.
[Counts](../findings/README.md) include unread checks. Positive counts
appear beside machines and contribute to the inbox total. The tree
supplies no machine status badge or separate list of work waiting on
someone else. The Settings count defaults to zero.

A fleet failure can leave always-present machines usable and add a group
with the reason. With no fallback machines `spwn pages list` can fail with
`navigation.fleet-unread`. Even listing can require machine and switch
reads. A fleet error can supply a validated button on the group or on an
unread page. A part's own refusal gives its code and reason without
that button. A faulty remedy or a [presented document](../host/pages.ts)
that fails validation or does not fit its pattern can fail the call.
This reader returns a document, `absent` or `unread`. It supplies no
loading state or general deadline.
