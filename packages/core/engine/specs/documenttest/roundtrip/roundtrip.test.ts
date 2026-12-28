import { marshal } from '../../../../kernel/call/json.ts';
import { screen, trend } from '../../../../kernel/page/cards.ts';
import { amount, duration, pressed, spark } from '../../../../kernel/page/cells.ts';
import {
    ask,
    asks,
    badge,
    briefs,
    browser,
    card,
    cards,
    chip,
    choice,
    choosing,
    code,
    fact,
    facts,
    field,
    figure,
    form,
    glyphs,
    held,
    instant,
    item,
    list,
    measured,
    meter,
    named,
    notice,
    open,
    option,
    document as page,
    panel,
    pick,
    quantity,
    rest,
    said,
    setting,
    share,
    shares,
    sketch,
    sought,
    sound,
    split,
    stage,
    stepped,
    steps,
    swatches,
    switcher,
    table,
    text,
    tile,
    tiles,
    twig,
    whatHolds,
    word,
    words,
    written,
} from '../../../../kernel/page/page.ts';
import type { Block, Document } from '../../../../kernel/page/page.ts';
import { series } from '../../../../kernel/page/quantity.ts';
import { document } from '../../../__tests__/documenttest/decode.ts';

const call = ask({
    arguments: { mode: 'on' },
    asks: asks({ kind: 'yes' }),
    call: 'example.set',
    label: 'On',
    target: 'dev',
    weight: 'plain',
});

function see(weight: string): ReturnType<typeof open> {
    return open({ label: 'See', page: 'machine/disk', weight });
}

const at = '2026-11-30T00:00:00Z';

const used = tile({
    reads: measured({ amount: quantity({ of: 64, unit: 'GB', value: 21 }) }),
    series: series({ ceiling: 100, measure: 1, points: [1, 2] }),
    title: 'Used',
});

const images = tile({ reads: said({ words: 'not read' }), title: 'Images' });

const row = [
    pressed({ action: call }),
    amount({ amount: quantity({ unit: 'count', value: 2 }) }),
    meter({ amount: quantity({ unit: 'percent', value: 40 }), measure: 2 }),
    spark({ amount: quantity({ unit: 'MB', value: 1 }), series: series({ points: [1] }) }),
    instant({ at }),
    badge({ text: 'ok', tone: 'ok' }),
    duration({ seconds: 60 }),
    named({ label: 'dev', mark: 'machine', opens: 'machine/dev' }),
    text({ quiet: true, text: 'quiet' }),
];

const dev = card({
    figures: [figure({ reads: said({ words: 'low' }), title: 'CPU' })],
    label: 'dev',
    line: 'up',
    mark: 'machine',
    preview: rest({ at, says: 'idle', state: 'running' }),
});

const lab = card({ label: 'lab', mark: 'machine', preview: screen({ at }) });

const box = card({
    label: 'box',
    mark: 'machine',
    preview: trend({ measured: 'cpu', series: series({ points: [3] }), span: 60 }),
});

const ports = card({ label: 'Ports', mark: 'arrows', switch: switcher({ on: true, press: call }) });

const tokens = card({
    label: 'Tokens',
    mark: 'shapes',
    opens: 'x',
    preview: swatches({ colours: ['blue'], says: '1 colour' }),
});

const marks = card({
    label: 'Marks',
    mark: 'pack',
    preview: glyphs({ marks: ['grid'], says: '1 mark' }),
});

const boards = card({ label: 'Boards', mark: 'image', preview: sketch({ says: '1 kept' }) });

const failing = item({
    label: 'Then it shows 4',
    tone: 'bad',
    value: badge({ text: 'saw 5', tone: 'bad' }),
});

const apps = share({ amount: quantity({ unit: 'GB', value: 8 }), label: 'Apps' });

const free = share({ amount: quantity({ unit: 'GB', value: 56 }), label: 'Free' });

const since = fact({ label: 'Since', value: text({ text: 'an hour' }) });

const about = words({ text: 'It.', title: 'About' });

const beside = panel({ blocks: [words({ text: 'a', title: 'A' })], label: 'a', mark: 'file' });

const off = open({ label: 'Off', page: 'x', weight: 'plain' });

const mode = choice({
    options: [choosing({ action: call, picked: true }), choosing({ action: off })],
});

const tableBlock = table({
    aside: badge({ text: '3', tone: 'plain' }),
    columns: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
    none: 'No job.',
    rows: [row],
});

const cardsBlock = cards({
    cards: [dev, lab, box, ports, tokens, marks, boards],
    title: 'Machines',
});

const listBlock = list({
    aside: badge({ text: '1 failing', tone: 'bad' }),
    items: [item({ label: 'Given a tree', tone: 'ok' }), failing],
    title: 'a.spec',
});

const holdsBlock = whatHolds({
    rows: [
        held({
            label: 'apps',
            parts: [chip({ label: 'bat', mark: 'app' }), word({ text: 'and' })],
        }),
    ],
    title: 'Holds',
});

const browserBlock = browser({
    beside,
    none: 'No file.',
    rows: [twig({ deep: 1, id: 'a', label: 'a' })],
    sought: sought({ label: 'Find' }),
});

const stepsBlock = steps({
    foot: '1 of 1',
    on: stepped({ field: field({ argument: 'name', label: 'Name' }), label: 'One' }),
    steps: [stage({ current: true, label: 'One', opens: 'x' })],
    title: 'Pair',
});

const formBlock = form({
    rows: [
        setting({ control: mode, label: 'Mode' }),
        setting({ control: switcher({ on: true, press: call }), label: 'Lid' }),
    ],
    title: 'Settings',
});

const blocks: readonly Block[] = [
    notice({ action: see('plain'), detail: '2 GB left.', title: 'Full', tone: 'warn' }),
    tiles({ tiles: [used, images] }),
    briefs({ none: 'Nothing.' }),
    tableBlock,
    cardsBlock,
    listBlock,
    shares({ parts: [apps], rest: free }),
    code({ lines: [written({ change: 'added', text: 'bat' })], title: 'Machinefile' }),
    holdsBlock,
    split({ main: [about], side: [facts({ facts: [since], title: 'Facts' })] }),
    browserBlock,
    stepsBlock,
    formBlock,
];

// value: a document that holds every kind of the kernel, written as the kernel writes it.
function everyKind(): Document {
    return page({
        actions: [call, see('primary')],
        blocks,
        says: 'Every kind.',
        scope: pick({ options: [option({ id: 'all', label: 'All' })], picked: 'all' }),
    });
}

describe('roundtrip', () => {
    test('testADocumentIsReadBackAsItWasWritten', () => {
        // Given - a document that holds every kind, written as the kernel writes it
        const drawn = everyKind();
        const raw = marshal(drawn);

        // When - it is read into the kernel's own types, and written again
        const read = document(raw);

        // Then - it is sound, and written again it is what was written
        expect(sound(drawn)).toBe('');
        expect(marshal(read)).toBe(raw);
    });
});
