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

## Component inventory

Use the examples in the [block tests](package/src/__tests__/blocks.test.tsx),
[card tests](package/src/__tests__/cards.test.tsx),
[layout tests](package/src/__tests__/layout.test.tsx) and
[state tests](package/src/__tests__/states.test.tsx) for the
[ordinary exports](package/src/index.ts). The host supplies readable
names, visible focus, empty copy and a way to leave a dialog and return
to its opener. Keep action text available when an icon is hidden.

| Export     | Example use           | Variants, state and access                                           |
| ---------- | --------------------- | -------------------------------------------------------------------- |
| `Badge`    | Label a status        | Pair its tone with text.                                             |
| `Briefs`   | Summarize a list      | Give an empty sentence if there are no rows.                         |
| `Button`   | Confirm a choice      | Plain, primary or danger. Check busy and disabled with the keyboard. |
| `Meter`    | Display a share       | The fill is decorative. Include units with the value.                |
| `Named`    | Identify a resource   | Keep its name readable beside its mark.                              |
| `Notice`   | Explain a condition   | Supply text that makes sense without color.                          |
| `Segment`  | Pick a range          | Label the group and set the pressed choice.                          |
| `Spark`    | Show a trend          | Give the current value in nearby text.                               |
| `Switch`   | Toggle a setting      | Name the switch. Check on, off and busy.                             |
| `Tiles`    | Compare figures       | Test short rows, four across and wrapped labels.                     |
| `Shares`   | Divide a total        | Include labels for each part.                                        |
| `Tone`     | Choose status colors  | Use plain, new, busy, ok, warn or bad with a named state.            |
| `Cards`    | Browse items          | Static or actionable. Check keyboard activation of a focusable card. |
| `Facts`    | Read related values   | Keep names beside their values when wrapping.                        |
| `Form`     | Group inputs          | Show validation at each labelled input.                              |
| `Glyphs`   | Preview marks         | Decorative. Name the sample outside it.                              |
| `List`     | Read items in order   | Give an empty explanation when the list is absent.                   |
| `Sketch`   | Preview a layout      | Decorative. Describe the layout separately.                          |
| `Swatches` | Preview colors        | Decorative. Name the colors separately.                              |
| `Well`     | Preview a card        | Screen and series previews need a text equivalent.                   |
| `Chip`     | Choose a filter       | Provide a short, distinct button name.                               |
| `Code`     | Inspect a file        | Preserve line order and check long lines.                            |
| `Files`    | Navigate a tree       | Label row actions and indicate the current page.                     |
| `Holds`    | Read allocations      | Include quantities with their names.                                 |
| `Choose`   | Select a value        | Name the control. A refusal sets invalid and raises an alert.        |
| `Field`    | Enter a value         | Check focus, a valid input and an invalid input with its alert.      |
| `Head`     | Introduce a page      | Check the title with and without actions.                            |
| `Section`  | Group related content | Keep heading order and give each action a name.                      |
| `Sheet`    | Confirm or edit       | Named modal dialog. Check dismissal and focus return.                |
| `Split`    | Compare two panels    | Preserve reading order when panels stack.                            |
| `Tabs`     | Switch views          | Label the tab list and identify the selected tab.                    |
| `Words`    | Explain a choice      | Check text wrapping and zoom.                                        |
| `Dropped`  | Show a menu           | Label the dialog and check keyboard dismissal.                       |
| `Find`     | Search pages          | Named search field and results dialog. Check an empty result.        |
| `Guide`    | Choose a page         | Name the dialog and mark the current page.                           |
| `Blank`    | Explain an empty body | Provide a title, reason and optional next action.                    |
| `Loading`  | Wait for a page       | Name the busy status. Replace it on completion or failure.           |
| `RowBone`  | Wait for one item     | Supply the name and current status. Clear busy when complete.        |
| `Table`    | Compare records       | Label the table. Check empty, static and actionable rows.            |

### Graphite

See the [public contract](package/contract/graphite.ts), the
[specimen examples](package/src/graphite/specimen.tsx) and the
[window using them](../../app/desktop/src/infrastructure/inbound/window).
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
| `Slot`        | Choose a segment color  | Use k1 through k4 or rest. Include the same mark in the legend.              |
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
