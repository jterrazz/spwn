# page

The document of a page: fifteen blocks of a closed list, written once for every face that draws one.

## Owns

- [Block kinds](block.ts), [buttons](button.ts) and the [page](page.ts) they form.
- [Navigation](navigation.ts) and the [wire representation](wire.ts) a reader checks.

## Never

- Imports a component or chooses its visual treatment.
- Runs the action named by a button.

A [document](document.ts) can offer at most two next steps in its heading.
The [host](../../engine/host/pages.ts) checks `sound` and `fits` before
returning a presented document. The [pattern check](pattern.ts) applies to
top-level blocks only. The contents of a split and the panel beside a
browser still pass through [block validation](block.ts). No pattern
admits `steps` at the top level. The [desktop Guide](../../../app/desktop/src/infrastructure/outbound/around/guide.ts)
builds its own steps.

Keep routing, markup and styling in the face. Use [page names](navigation.ts)
and `machinePlace` for destinations, tones for emphasis and named tokens
for [swatches](cards.ts). Treat text as data. A shape check does not
sanitize arbitrary strings. The face chooses how many cards fit in a row.

## What goes on the wire?

Use the [makers](fields.ts) to keep `kind` first and `state` last when
present. Give required empty lists as `[]`, never `null`. A change to a
[variant or word](closed.ts) in the wire shape can move every channel
mark that includes it. Check the [icon list](icon.ts), the nine
[cell kinds](cells.ts) and the [navigation shape](navigation-wire.ts).
The presence of three spaces in the shape does not enable every space.

A button opens a page or requests a call. Pass [arguments](button.ts)
as text keyed by input name. Use `none`, `yes` or `name` for confirmation.
Only `name` requires the input to type. The call declaration supplies the
question, consequence and possible loss. Disable a button that `waits`
for unavailable work. A button cannot authorize a call.

On a [form](form.ts), a choice needs at least two buttons and exactly
one selection. A switch on a form or card must supply a button for a press. See the
[Awake form](../../../extensions/awake/internal/application/page.ts)
and the [Storage shares](../../../extensions/storage/internal/application/page.ts)
for examples.

## How does a page reach a face?

An extension [page](../../extension/page.ts) needs a unique lowercase id,
a title, a recognized icon, an order from 1 without ties in its space,
one of six [patterns](pattern.ts) and its own read call in `answers`.
Keep the read free of changes. An optional `brief` supplies a summary
for views such as the overview.

Choose one body. A `blocks` presenter uses the answer alone. It should
perform no I/O and read no clock. A [coded body](../../../specs/architecture/__setup__/rules/paged.ts)
names `display/<code>.ts`. The app supplies the frame and confirmation
sheets. A declaration passing a file check does not prove a face renders it.

Declare every call a button can ask in `acts`. An extension uses only its
own calls. Core pages may refer to other core calls. The [host](../../engine/host/pages.ts)
checks presented documents for undeclared calls and invalid page names.
On a single-machine read, `emptyWhen` can turn a named, declared refusal
into an empty state. Other failures can still reach the caller.

Only a blocks page can supply `every`. For a [scope](../../extension/scoped.ts)
of `all` or a machine name, preserve the supplied machine order. Each row
holds either an answer or `missed` with a reason and possibly a refusal
code. One failed machine can leave the other rows readable. A fleet lookup
or presentation failure can still fail the page.

[Page and navigation reads](../../engine/navigation/contract/navigation.ts)
return once. Call `pages.read` or `navigation.read` again to refresh.
A successful answer provides no subscription.

## Where does a new block need to work?

Start with the closed list in [block.ts](block.ts) and its [tests](__tests__/blocks.test.ts).
Check the [reader](read.ts) and each place that draws the document.
The [shared components](../../../ui/components/README.md) own the presentation.
