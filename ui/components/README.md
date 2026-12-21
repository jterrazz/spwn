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

## What should the host provide?

Keep product components in the owner's display. The host owns the page
frame, reads the data and supplies the document, product wording and
marks. Components do not fetch or retain the response. They can keep
local interaction state such as [chart hover](package/src/graphite/data.tsx)
and [tab overflow](package/src/graphite/tabs.tsx). Some controls provide
their own labels and empty text, including [Find](package/src/over.tsx).

- For [buttons](package/src/blocks.tsx) use `primary`, `plain` or `danger`.
  Busy, disabled or waiting buttons cannot be pressed. Supply accessible
  names for a switch or segmented choice. The selected segment and the
  switch's checked state come from the caller.
- The ordinary blocks use `ok`, `warn`, `bad`, `new`, `busy` or `plain`
  in `data-tone`. [Graphite](package/src/graphite/marks.tsx) has a
  separate set. Do not rely on color to name a status.
- Pass values as well as a graph. [Shares](package/src/shares.tsx)
  includes labels. Tiles normally fit four per line. A set of two or
  three fills the row. Supply an empty sentence for briefs and
  [tables](package/src/table.tsx). Use [Loading or Blank](package/src/states.tsx)
  to distinguish a pending read from an empty page.

## Where do shared styles go?

The ordinary `ui-` classes depend on the host's custom properties.
The [theme](../theme/README.md) has no generated stylesheet yet.
Use the package exports `@spwn/components/graphite` and
`@spwn/components/graphite.css` for Graphite. Its [sheet](package/src/graphite/graphite.css)
loads the Geist faces, tokens, base and shared component rules.

Keep [common styles](package/src/graphite/components.css) here, including
`.tbl`, `.nbtn`, `.seg`, `.disc`, `pre.code`, `.fig`, `.swt`, `.wgrid`,
`.kv`, `.pop` and `.cmdline`. Pages should add only their own rules.

The [desktop proof](../../app/desktop/specs/website/__setup__/foundation.ts)
uses `@spwn/components/graphite/specimen` for the specimen and inline
styles. The regular Graphite export omits both. The [window case](../../app/desktop/specs/website/window/__setup__/states/foundation.ts)
checks selected parts at widths 390 and 1440. A match cannot establish
the appearance of every component on every page.
