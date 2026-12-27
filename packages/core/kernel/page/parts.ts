import { wire } from '../schema/schema.ts';
import type { Wired } from '../schema/schema.ts';
import type { Button } from './button.ts';
import { tones, units } from './words.ts';

export const text = wire.text();

export const said = wire.sometimes(text);

export const texts = wire.list(text);

export const flag = wire.bool();

export const whole = wire.integer();

export const tone = wire.words(...tones);

// value: a number as the engine gives it, with the unit it is in.
export const quantityWire = wire.vocabulary('Quantity', {
    note: said,
    of: wire.sometimes(wire.number()),
    things: said,
    unit: wire.words(...units),
    value: wire.number(),
});

// value: words under a tone, where no kind is said.
export const stampWire = wire.vocabulary('Stamp', { text, tone });

const series = wire.vocabulary('Series', {
    ceiling: wire.number(),
    measure: whole,
    points: wire.list(wire.number()),
});

const asks = wire.vocabulary('Asks', { input: said, kind: text });

const ask = wire.vocabulary('Ask', {
    arguments: wire.sometimes(wire.map(text)),
    asks,
    call: text,
    label: text,
    target: said,
    waits: said,
    weight: text,
});

const open = wire.vocabulary('Open', { label: text, page: text, weight: text });

// value: a button of the two kinds, as the wire carries it: a call asked, or a page opened.
export const buttonWire: Wired<Button> = wire.variants('kind', { call: ask, open });

export const buttons = wire.list(buttonWire);

const pressed = wire.vocabulary('Pressed', { action: buttonWire });

const amount = wire.vocabulary('Amount', { amount: quantityWire });

const meter = wire.vocabulary('Meter', {
    amount: quantityWire,
    measure: whole,
    whole: wire.sometimes(flag),
});

const spark = wire.vocabulary('Spark', { amount: quantityWire, series });

const instant = wire.vocabulary('Instant', { at: text });

const badge = wire.vocabulary('Badge', { text, tone });

const duration = wire.vocabulary('Duration', { seconds: whole });

const named = wire.vocabulary('Named', { label: text, mark: text, nested: flag, opens: said });

const plain = wire.vocabulary('Text', { quiet: flag, text });

export const cell = wire.variants('kind', {
    action: pressed,
    amount,
    badge,
    duration,
    instant,
    meter,
    named,
    spark,
    text: plain,
});

export const aside = wire.sometimes(cell);

const measured = wire.vocabulary('Measured', { amount: quantityWire });

const spoken = wire.vocabulary('Said', { figure: said, words: text });

const reading = wire.variants('kind', { amount: measured, said: spoken });

export const tile = wire.vocabulary('Tile', {
    line: text,
    reads: reading,
    series: wire.sometimes(series),
    title: text,
});

export const brief = wire.vocabulary('Brief', { says: text, title: text });

const swatches = wire.vocabulary('Swatches', { colours: texts, says: text });

const glyphs = wire.vocabulary('Glyphs', { marks: texts, says: text });

const rest = wire.vocabulary('Rest', { at: text, says: text, state: text });

const screen = wire.vocabulary('Screen', { at: text });

const trend = wire.vocabulary('Trend', { measured: text, series, span: whole });

const sketch = wire.vocabulary('Sketch', { says: text });

const preview = wire.variants('kind', {
    colours: swatches,
    marks: glyphs,
    rest,
    screen,
    series: trend,
    sketch,
});

const switcher = wire.vocabulary('Switch', {
    kind: wire.words('switch'),
    on: flag,
    press: buttonWire,
});

const choosing = wire.vocabulary('Choosing', { action: buttonWire, picked: flag });

const choice = wire.vocabulary('Choice', { options: wire.list(choosing) });

const control = wire.variants('kind', { choice, switch: switcher });

const figure = wire.vocabulary('Figure', { reads: reading, title: text });

export const card = wire.vocabulary('Card', {
    badge: wire.sometimes(stampWire),
    figures: wire.sometimes(wire.list(figure)),
    label: text,
    line: text,
    mark: text,
    nested: flag,
    opens: said,
    preview: wire.sometimes(preview),
    switch: wire.sometimes(switcher),
    trailing: said,
});

export const share = wire.vocabulary('Share', { amount: quantityWire, label: text });

export const written = wire.vocabulary('Written', { change: text, text });

const chip = wire.vocabulary('Chip', { label: text, mark: text, opens: said, quiet: flag });

const word = wire.vocabulary('Word', { text });

const part = wire.variants('kind', { chip, word });

export const held = wire.vocabulary('Held', { label: text, parts: wire.list(part) });

const waits = wire.vocabulary('Waits', { amount: quantityWire, urgent: flag });

export const twig = wire.vocabulary('Twig', {
    current: flag,
    deep: whole,
    id: text,
    label: text,
    note: wire.sometimes(waits),
    page: said,
    small: said,
    unfolded: wire.sometimes(flag),
});

export const fact = wire.vocabulary('Fact', { label: text, value: cell });

export const stage = wire.vocabulary('Stage', {
    current: flag,
    label: text,
    opens: text,
    tone: wire.sometimes(tone),
});

const typed = wire.vocabulary('Field', { argument: text, label: text, text });

export const stepped = wire.vocabulary('Stepped', {
    actions: buttons,
    badge: wire.sometimes(stampWire),
    detail: text,
    field: wire.sometimes(typed),
    label: text,
    needed: text,
    says: text,
});

export const setting = wire.vocabulary('Setting', { control, detail: text, label: text });

export const item = wire.vocabulary('Item', { label: text, tone, value: aside });

const option = wire.vocabulary('Option', { id: text, label: text });

export const pick = wire.vocabulary('Pick', { options: wire.list(option), picked: text });
