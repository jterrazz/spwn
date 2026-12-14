# components

The generic components every display is drawn with.

A page of the desktop has a frame only Spwn draws, and a body made of these. They are React components, each drawn from the values it is handed.

| Component | Draws                                                                             |
| --------- | --------------------------------------------------------------------------------- |
| `Notice`  | one thing said above the rest, under its tone                                     |
| `Button`  | a button under its weight: `primary`, `plain` or `danger`                         |
| `Segment` | a few options side by side, one of them picked                                    |
| `Spark`   | a small series of bars, then its figure                                           |
| `Meter`   | a share drawn as a bar, then its figure                                           |
| `Shares`  | a whole cut in its shares as one bar, then each by its label and what it holds    |
| `Switch`  | a switch, on or off, named for a reader of the screen                             |
| `Tiles`   | a row of summaries, four to a line: a figure, its unit, a line, a series if given |
| `Briefs`  | one compact line of titles and their few words, or one sentence when it has none  |
| `Table`   | rows under a title, and one sentence in their place when there is none            |
| `Badge`   | a few words under a tone, as a pill                                               |
| `Named`   | a thing by its name, behind the mark its host hands                               |
| `Loading` | the body of a page being read: its shapes, empty, and words that say it is read   |
| `Blank`   | a body with nothing to draw: a mark, what is the case, and why or what comes next |

A tone is one of `ok`, `warn`, `bad`, `new`, `busy` and `plain`, carried as `data-tone`, and `components.css` gives each its colour.

`package/src/graphite/` is Graphite v3, the design system of the window being rebuilt beside the old one (`app/desktop/src/infrastructure/inbound/graphite/`): its tokens and the Geist faces (`graphite.css`), and the generic components of its spec, each drawn with the class structure of the design's demo so a built page measures against it. Its tests draw each of them once in `specimen.tsx`, which `package/contract/specimen.ts` hands the graphite build as `./graphite/specimen` and the public `./graphite` leaves out, and read what the page computes for every row of the spec's token and component tables.

Its sheet also holds, once, the rules the pages share and that name no product noun: the table (`.tbl`), the name button (`.nbtn`), the segmented choice (`.seg`), the disclosure (`.disc`), the code block (`pre.code`), the figure (`.fig`), the switch (`.swt`), the widget grid (`.wgrid`), the key and value list (`.kv`), the popover (`.pop`) and the command line (`.cmdline`). A page's sheet keeps only its product rules (`.tbl.fleet`, `.tbl.mtx`, `.pcard`), and never ports one of these again.

A program reaches the Graphite components through `package/contract/graphite.ts`, exported as `./graphite`, and its stylesheet through `package/contract/graphite.css`, exported as `./graphite.css`: the brick's one contract, and the only door rule I-04 opens into a brick whose package is its `package/` folder.

Still false: the colours and sizes these are drawn with are read from the host's stylesheet as custom properties, since `ui/theme` generates none yet.

## Owns

- `package/contract/`: what a program draws the new window with: the Graphite components and their types (`graphite.ts`), their stylesheet (`graphite.css`), and the specimen the graphite build measures (`specimen.ts`).
- `package/src/blocks.tsx`: the blocks a body is made of, and what a cell of a table is drawn with.
- `package/src/shares.tsx`: a whole in its shares.
- `package/src/table.tsx`: the table, and a row of it.
- `package/src/states.tsx`: what stands in place of a body that is being read, or that has nothing to draw.
- `package/src/components.css`: how each is drawn, every class under the prefix `ui-`.

## Never

- A component that names a product noun: it is a `display/`, in the brick that owns the noun.
- A request, or a state it keeps of what was read: a component is drawn from what it is handed.
- An icon: the mark of a thing is handed by the host that draws it.
- A sentence of its own: every word drawn is handed.
