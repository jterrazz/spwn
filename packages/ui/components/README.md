# components

The generic components every display is drawn with.

## Owns

- [The components of Graphite](package/contract/graphite.ts), the look of the window,
  and [their stylesheet](package/contract/graphite.css).
- The [specimen](package/contract/specimen.ts), one page that shows them all.

## Never

- Opens the connection to a machine.
- Decides which operation an action invokes or whether it has consent.

## What changes with a component?

Check the [package exports](package/package.json) and the
[component tests](package/src/graphite/__tests__/). Check the component with the
styles its consumer actually loads. For the effect on a complete view, run the
[desktop stories](../../../docs/guides/test.md#what-runs-on-linux).

## What should the host provide?

Keep product components in the owner's display. The host owns the page
frame, reads the data and supplies the product wording and marks.
Components do not fetch or retain the response. They can keep
local interaction state such as [chart hover](package/src/graphite/data.tsx)
and [tab overflow](package/src/graphite/tabs.tsx).

- Pass values as well as a graph.
- Do not rely on color to name a status.
- Supply readable names, visible focus and empty copy. Keep action text
  available when an icon is hidden.

## Where do shared styles go?

Use the package exports `@spwn/components/graphite` and
`@spwn/components/graphite.css`. The [sheet](package/src/graphite/graphite.css)
loads the Geist faces, tokens, base and shared component rules.

Keep [common styles](package/src/graphite/components.css) here, including
`.tbl`, `.nbtn`, `.seg`, `.disc`, `pre.code`, `.fig`, `.swt`, `.wgrid`,
`.kv`, `.pop` and `.cmdline`. Pages should add only their own rules.

The [desktop proof](../../../apps/desktop/specs/website/__setup__/foundation.ts)
uses `@spwn/components/graphite/specimen` for the specimen and inline
styles. The regular Graphite export omits both. The [window case](../../../apps/desktop/specs/website/window/__setup__/states/foundation.ts)
checks selected parts at widths 390 and 1440. A match cannot establish
the appearance of every component on every page.

## Component inventory

See the [public contract](package/contract/graphite.ts), the
[specimen examples](package/src/graphite/specimen.tsx) and the
[window using them](../../../apps/desktop/src/infrastructure/inbound/window).
Check system light and dark modes, keyboard focus, a narrow window and
reduced motion. Graphite skips transitions and animation with reduced
motion. The window also pauses decoration while hidden.

| Export        | Example use             | Variants, state and access                                                   |
| ------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `Button`      | Start an action         | Regular or small, icon optional. Give it a label and check disabled.         |
| `Weight`      | Set action emphasis     | Secondary by default, also primary, quiet and danger.                        |
| `Chart`       | Inspect history         | Label the image, show the range and give current values outside hover.       |
| `Measured`    | Supply one chart point  | Use null for a gap and a number for a measurement.                           |
| `HealthCount` | Read check results      | Give the pass count and total. Distinguish failures and missing checks.      |
| `Meter`       | Compare against a limit | Regular or wide, normal or high. Supply a positive maximum and text.         |
| `Ring`        | Show progress           | Decorative. Give the progress in words as well.                              |
| `ShareBar`    | Allocate capacity       | Base, big or xl. Label parts including kept, adding and leaving in a legend. |
| `Share`       | Describe an allocation  | Supply its name and fraction of the total.                                   |
| `Slot`        | Choose a segment color  | Use k1 through k6 or rest. Include the same mark in the legend.              |
| `PageHead`    | Identify a page         | Title with optional subtitle, tile and actions. Check long names.            |
| `Row`         | List a resource         | Static or opening button. Keep other buttons outside an opening button.      |
| `RowText`     | Describe a row          | Put the distinguishing name first, then supporting text.                     |
| `Section`     | Introduce a group       | Bare or padded content, optional action and description.                     |
| `Chip`        | Show a filter           | Plain or solid. Pass a press handler for a button.                           |
| `Count`       | Count related items     | Give a title and nearby context for readers without hover.                   |
| `Dot`         | Mark state              | Decorative, optional one-time ripple. Include the state in text.             |
| `Tone`        | Set dot color           | Ok, busy, off, warn or bad.                                                  |
| `Tag`         | Filter by a tag         | Its name labels the button.                                                  |
| `Toast`       | Show confirmation       | Include the outcome in text. The host owns announcements.                    |
| `Tabs`        | Navigate a machine      | Name the tab list. Keep selection visible as it overflows.                   |
| `Tab`         | Describe a destination  | Give a name and a label for any count.                                       |
| `Arrow`       | Scroll the tab list     | Give each icon button a directional label.                                   |
| `Specimen`    | Exercise Graphite       | [Proof export](package/contract/specimen.ts) for checking a range of states. |
| `graphite`    | Style the specimen      | Inline sheet from the proof export. Load it before measuring.                |

## Inspect a component in the browser

The [Spwn Workshop](../../../workshop/README.md) discovers the desktop stories and renders this contract in React DOM. Use the optional `@spwn/components/float.css` after Graphite for the monochrome appearance and semantic instrument colors. The product supplies the state to SwitchRow, the selected value to Segments and the series to Trace. Pass a reason when a setting is unread. A gap in a series keeps its horizontal position.
