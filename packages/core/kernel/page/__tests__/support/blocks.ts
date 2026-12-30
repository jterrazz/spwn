import {
    ask,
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
    held,
    instant,
    item,
    list,
    notice,
    panel,
    quantity,
    rest,
    said,
    setting,
    share,
    shares,
    sought,
    split,
    stage,
    stamp,
    stepped,
    steps,
    swatches,
    switcher,
    table,
    text,
    tiles,
    twig,
    whatHolds,
    word,
    words,
    written,
} from '../../page.ts';
import type { Ask, Block, Quantity } from '../../page.ts';

export function plain(call: string, label: string, others: Partial<Ask> = {}): Ask {
    return ask({ call, label, weight: 'plain', ...others });
}

const tasks = figure({ reads: said({ words: 'none' }), title: 'Tasks' });
const asleep = rest({ at: '2026-11-29T10:00:00Z', says: 'asleep', state: 'stopped' });
const switchOff = switcher({ on: true, press: plain('example.off', 'Off') });

const ada = card({
    badge: stamp({ text: 'busy', tone: 'busy' }),
    figures: [tasks],
    label: 'ada',
    line: 'at work',
    mark: 'a1',
    preview: asleep,
    switch: switchOff,
});

const tokens = card({
    label: 'Tokens',
    line: 'colour',
    mark: 't1',
    opens: 'machine/look/tokens',
    preview: swatches({ colours: ['blue', 'ok'], says: '2 colours' }),
});

const looks = cards({
    aside: badge({ text: 'new', tone: 'new' }),
    cards: [ada, tokens],
    title: 'Looks',
});

const turnedOff = choosing({ action: plain('example.off', 'Off') });
const oneHour = plain('example.say', '1 h', { arguments: { for: '1h' } });
const chosen = choosing({ action: oneHour, picked: true });
const sayIt = setting({
    control: choice({ options: [turnedOff, chosen] }),
    detail: 'Once a day',
    label: 'Say it',
});
const loud = setting({
    control: switcher({ on: true, press: plain('example.say', 'Loud') }),
    detail: 'Otherwise it whispers',
    label: 'Loud',
});

const greeting = form({
    aside: badge({ text: 'on', tone: 'ok' }),
    rows: [sayIt, loud],
    title: 'Greeting',
});

const setup = steps({
    foot: 'Each can be changed later.',
    on: stepped({
        badge: stamp({ text: 'Allowed', tone: 'ok' }),
        detail: 'macOS asks once.',
        field: field({ argument: 'name', label: 'Name', text: 'studio' }),
        label: 'Network',
        says: 'It reaches the machines.',
    }),
    steps: [
        stage({ label: 'Welcome', opens: 'guide/welcome', tone: 'ok' }),
        stage({ current: true, label: 'Network', opens: 'guide/network' }),
    ],
    title: 'Setup',
});

const failing = list({
    aside: badge({ text: '1 of 2 failing', tone: 'bad' }),
    items: [
        item({ label: 'Given a tree', tone: 'ok' }),
        item({
            label: 'Then it shows 4 kinds',
            tone: 'bad',
            value: badge({ text: 'saw 5', tone: 'bad' }),
        }),
    ],
    title: 'library.spec',
});

function gigabytes(value: number): Quantity {
    return quantity({ unit: 'GB', value });
}

// value: one block of each of the fifteen kinds, in the order the brick lists them.
export const everyBlock: readonly Block[] = [
    notice({ title: 'Welcome', tone: 'plain' }),
    tiles(),
    briefs({ none: 'Nothing to say.' }),
    table({
        aside: text({ quiet: true, text: '3 of 5' }),
        columns: ['Name'],
        none: 'No machine.',
        title: 'Machines',
    }),
    looks,
    code({ lines: [written({ change: 'added', text: 'greeting: hello' })], title: 'Machinefile' }),
    whatHolds({
        rows: [
            held({
                label: 'Skills',
                parts: [chip({ label: 'review', mark: 'r1' }), word({ text: 'and' })],
            }),
        ],
        title: 'Made of',
    }),
    words({ text: 'It keeps the notes.', title: 'About' }),
    browser({
        beside: panel({ label: 'Notes', mark: 'n1', says: 'A file.' }),
        none: 'No file.',
        rows: [twig({ deep: 0, id: 'notes', label: 'Notes' })],
        sought: sought({ label: 'Search' }),
    }),
    facts({
        facts: [fact({ label: 'Since', value: instant({ at: '2026-11-29T10:00:00Z' }) })],
        title: 'Facts',
    }),
    split({ main: [words({ text: 'It.', title: 'Left' })] }),
    setup,
    greeting,
    shares({
        parts: [share({ amount: gigabytes(2), label: 'Notes' })],
        rest: share({ amount: gigabytes(6), label: 'Free' }),
    }),
    failing,
];
