import { wire } from '../schema/schema.ts';
import type { Wired } from '../schema/schema.ts';
import type { Block } from './block.ts';
import type { Button } from './button.ts';
import type { Document } from './document.ts';
import { tones, units } from './words.ts';

// value: a number as the engine gives it, with the unit it is in.
export const quantityWire = wire.vocabulary('Quantity', {
    note: wire.sometimes(wire.text()),
    of: wire.sometimes(wire.number()),
    things: wire.sometimes(wire.text()),
    unit: wire.words(...units),
    value: wire.number(),
});

// value: words under a tone, where no kind is said.
export const stampWire = wire.vocabulary('Stamp', { text: wire.text(), tone: wire.words(...tones) });

const series = wire.vocabulary('Series', {
    ceiling: wire.number(),
    measure: wire.integer(),
    points: wire.list(wire.number()),
});

const asks = wire.vocabulary('Asks', { input: wire.sometimes(wire.text()), kind: wire.text() });

// value: a button of the two kinds, as the wire carries it: a call asked, or a page opened.
export const buttonWire: Wired<Button> = wire.variants('kind', {
    call: wire.vocabulary('Ask', {
        arguments: wire.sometimes(wire.map(wire.text())),
        asks,
        call: wire.text(),
        label: wire.text(),
        target: wire.sometimes(wire.text()),
        waits: wire.sometimes(wire.text()),
        weight: wire.text(),
    }),
    open: wire.vocabulary('Open', { label: wire.text(), page: wire.text(), weight: wire.text() }),
});

const press = wire.vocabulary('Pressed', { action: buttonWire });

const amount = wire.vocabulary('Amount', { amount: quantityWire });

const meter = wire.vocabulary('Meter', {
    amount: quantityWire,
    measure: wire.integer(),
    whole: wire.sometimes(wire.bool()),
});

const spark = wire.vocabulary('Spark', { amount: quantityWire, series });

const instant = wire.vocabulary('Instant', { at: wire.text() });

const badge = wire.vocabulary('Badge', { text: wire.text(), tone: wire.words(...tones) });

const duration = wire.vocabulary('Duration', { seconds: wire.integer() });

const named = wire.vocabulary('Named', {
    label: wire.text(),
    mark: wire.text(),
    nested: wire.bool(),
    opens: wire.sometimes(wire.text()),
});

const text = wire.vocabulary('Text', { quiet: wire.bool(), text: wire.text() });

const cell = wire.variants('kind', {
    action: press,
    amount,
    badge,
    duration,
    instant,
    meter,
    named,
    spark,
    text,
});

const reading = wire.variants('kind', {
    amount: wire.vocabulary('Measured', { amount: quantityWire }),
    said: wire.vocabulary('Said', { figure: wire.sometimes(wire.text()), words: wire.text() }),
});

const tile = wire.vocabulary('Tile', {
    line: wire.text(),
    reads: reading,
    series: wire.sometimes(series),
    title: wire.text(),
});

const brief = wire.vocabulary('Brief', { says: wire.text(), title: wire.text() });

const preview = wire.variants('kind', {
    colours: wire.vocabulary('Swatches', { colours: wire.list(wire.text()), says: wire.text() }),
    marks: wire.vocabulary('Glyphs', { marks: wire.list(wire.text()), says: wire.text() }),
    rest: wire.vocabulary('Rest', { at: wire.text(), says: wire.text(), state: wire.text() }),
    screen: wire.vocabulary('Screen', { at: wire.text() }),
    series: wire.vocabulary('Trend', {
        measured: wire.text(),
        series,
        span: wire.integer(),
    }),
    sketch: wire.vocabulary('Sketch', { says: wire.text() }),
});

const switcher = wire.vocabulary('Switch', {
    kind: wire.words('switch'),
    on: wire.bool(),
    press: buttonWire,
});

const control = wire.variants('kind', {
    choice: wire.vocabulary('Choice', {
        options: wire.list(wire.vocabulary('Choosing', { action: buttonWire, picked: wire.bool() })),
    }),
    switch: switcher,
});

const figure = wire.vocabulary('Figure', { reads: reading, title: wire.text() });

const card = wire.vocabulary('Card', {
    badge: wire.sometimes(stampWire),
    figures: wire.sometimes(wire.list(figure)),
    label: wire.text(),
    line: wire.text(),
    mark: wire.text(),
    nested: wire.bool(),
    opens: wire.sometimes(wire.text()),
    preview: wire.sometimes(preview),
    switch: wire.sometimes(switcher),
    trailing: wire.sometimes(wire.text()),
});

const share = wire.vocabulary('Share', { amount: quantityWire, label: wire.text() });

const written = wire.vocabulary('Written', { change: wire.text(), text: wire.text() });

const part = wire.variants('kind', {
    chip: wire.vocabulary('Chip', {
        label: wire.text(),
        mark: wire.text(),
        opens: wire.sometimes(wire.text()),
        quiet: wire.bool(),
    }),
    word: wire.vocabulary('Word', { text: wire.text() }),
});

const held = wire.vocabulary('Held', { label: wire.text(), parts: wire.list(part) });

const twig = wire.vocabulary('Twig', {
    current: wire.bool(),
    deep: wire.integer(),
    id: wire.text(),
    label: wire.text(),
    note: wire.sometimes(wire.vocabulary('Waits', { amount: quantityWire, urgent: wire.bool() })),
    page: wire.sometimes(wire.text()),
    small: wire.sometimes(wire.text()),
    unfolded: wire.sometimes(wire.bool()),
});

const blockWire: Wired<Block> = wire.lazy(() => block);

const panel = wire.vocabulary('Panel', {
    actions: wire.list(buttonWire),
    badge: wire.sometimes(stampWire),
    blocks: wire.list(blockWire),
    label: wire.text(),
    mark: wire.text(),
    says: wire.text(),
});

const fact = wire.vocabulary('Fact', { label: wire.text(), value: cell });

const stage = wire.vocabulary('Stage', {
    current: wire.bool(),
    label: wire.text(),
    opens: wire.text(),
    tone: wire.sometimes(wire.words(...tones)),
});

const stepped = wire.vocabulary('Stepped', {
    actions: wire.list(buttonWire),
    badge: wire.sometimes(stampWire),
    detail: wire.text(),
    field: wire.sometimes(
        wire.vocabulary('Field', { argument: wire.text(), label: wire.text(), text: wire.text() }),
    ),
    label: wire.text(),
    needed: wire.text(),
    says: wire.text(),
});

const setting = wire.vocabulary('Setting', {
    control,
    detail: wire.text(),
    label: wire.text(),
});

const item = wire.vocabulary('Item', {
    label: wire.text(),
    tone: wire.words(...tones),
    value: wire.sometimes(cell),
});

const aside = wire.sometimes(cell);

// value: one block of a page, of a closed list of fifteen, as the wire carries it: each by its kind.
const block = wire.variants('kind', {
    briefs: wire.vocabulary('Briefs', { briefs: wire.list(brief), none: wire.text() }),
    browser: wire.vocabulary('Browser', {
        beside: panel,
        none: wire.text(),
        rows: wire.list(twig),
        sought: wire.vocabulary('Sought', { label: wire.text(), text: wire.text() }),
    }),
    cards: wire.vocabulary('Cards', { aside, cards: wire.list(card), title: wire.text() }),
    code: wire.vocabulary('Code', { aside, lines: wire.list(written), title: wire.text() }),
    facts: wire.vocabulary('Facts', { facts: wire.list(fact), title: wire.text() }),
    form: wire.vocabulary('Form', { aside, rows: wire.list(setting), title: wire.text() }),
    holds: wire.vocabulary('Holds', { aside, rows: wire.list(held), title: wire.text() }),
    list: wire.vocabulary('List', { aside, items: wire.list(item), title: wire.text() }),
    notice: wire.vocabulary('Notice', {
        action: wire.sometimes(buttonWire),
        detail: wire.text(),
        title: wire.text(),
        tone: wire.words(...tones),
    }),
    shares: wire.vocabulary('Shares', { parts: wire.list(share), rest: share }),
    split: wire.vocabulary('Split', { main: wire.list(blockWire), side: wire.list(blockWire) }),
    steps: wire.vocabulary('Steps', {
        foot: wire.text(),
        on: stepped,
        steps: wire.list(stage),
        title: wire.text(),
    }),
    table: wire.vocabulary('Table', {
        aside,
        columns: wire.list(wire.text()),
        none: wire.text(),
        rows: wire.list(wire.list(cell)),
        title: wire.text(),
    }),
    tiles: wire.vocabulary('Tiles', { tiles: wire.list(tile) }),
    words: wire.vocabulary('Words', { aside, text: wire.text(), title: wire.text() }),
});

const pick = wire.vocabulary('Pick', {
    options: wire.list(wire.vocabulary('Option', { id: wire.text(), label: wire.text() })),
    picked: wire.text(),
});

// value: the document of a page as the wire carries it, every block, button and cell by its kind: the one description
// two builds compare, and the one a read of a page is checked against.
export const documentWire: Wired<Document> = wire.vocabulary('Document', {
    actions: wire.sometimes(wire.list(buttonWire)),
    blocks: wire.list(blockWire),
    none: wire.sometimes(wire.text()),
    says: wire.text(),
    scope: wire.sometimes(pick),
    span: wire.sometimes(pick),
    tabs: wire.sometimes(pick),
});
