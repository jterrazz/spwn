# components

The generic components every display is drawn with.

## Owns

- [Public components](package/src/index.ts), [their styles](package/src/components.css)
  and the [Graphite contract](package/contract/graphite.ts).
- How the display renders [blocks](package/src/blocks.tsx) and [cards](package/src/cards.tsx).
- [Specimens](package/contract/specimen.ts) for checking the visual vocabulary.

## Never

- Opens the connection to a machine.
- Decides which operation an action invokes or whether it has consent.

## What changes with a component?

Check the [package exports](package/package.json) and the [component tests](package/src/__tests__/).
A component needs its stylesheet and the theme variables of its host.
Graphite has [its own stylesheet](package/contract/graphite.css). Check the
component with the styles its consumer actually loads.
A new document block also needs a [kernel description](../../core/kernel/page/README.md).
For the effect on a complete view, run the [desktop stories](../../docs/guides/test.md#what-runs-on-linux).
