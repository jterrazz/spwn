import {
    document,
    everywhere,
    option,
    pick,
    strict,
    table,
    tiles,
    wire,
} from '@spwn/core/extension';
import type { Block, Cell, Document, Option, Tile } from '@spwn/core/extension';

import { activity } from '../../../contract/activity.ts';
import { blanks, rowOf, tilesOf, unread } from './figures.ts';

// value: the label each span is picked by, in the order the page offers them.
const spans: readonly Option[] = [
    option({ id: '6m', label: '6 min' }),
    option({ id: '1h', label: '1 h' }),
    option({ id: '24h', label: '24 h' }),
];

const missed = wire.document('', { code: wire.sometimes(wire.text()), why: wire.text() });

const scopedRow = wire.document('', {
    answer: wire.sometimes(activity),
    missed: wire.sometimes(missed),
    target: wire.text(),
});

const scopedActivity = wire.document('', {
    rows: wire.list(scopedRow),
    scope: wire.text(),
    span: wire.sometimes(wire.text()),
});

// value: the option of the span read, six minutes when none of them is.
function spanOf(id: string): Option {
    return spans.find((span) => span.id === id) ?? option({ id: '6m', label: '6 min' });
}

// value: the words of the scope that holds every machine, as the page offers it.
const everyLabel = 'All machines';

const none = 'What a machine reports appears here as soon as it does.';

// invariant: with no machine read, the four tiles are said "Not read", never a zero.
function blocks(held: readonly Tile[] | undefined, rows: readonly (readonly Cell[])[]): Block[] {
    const machines = table({
        columns: ['Machine', 'Kind', 'CPU', 'Memory', 'State'],
        none: 'No Mac is listed.',
        rows: rows.map((row) => [...row]),
        title: 'By machine',
    });
    const busiest = table({
        columns: ['Process', 'Machine', 'CPU', 'Memory'],
        none: 'No process is listed.',
        rows: [],
        title: 'Busiest',
    });
    return [tiles({ tiles: [...(held ?? blanks())] }), machines, busiest];
}

// invariant: the presenter is pure: it folds what `activity.show` answered into the document of the page, in the shape
// the desktop's Activity page draws, and says nothing the answer did not give. What was not read reads as words,
// never a zero; a series is drawn from two points read, the gaps left out; the disk and the network read how fast they
// moved, in megabytes a second; and what no meter reads yet, the busiest processes, is a table that lists none.
export function page(answer: string): Document {
    const read = strict(answer, activity);
    const picked = spanOf(read.span);
    const says = `last ${picked.label}`;
    const head = {
        none,
        says: read.machine === '' ? says : `${read.machine} · ${says}`,
        span: pick({ options: [...spans], picked: picked.id }),
    };
    if (read.samples.length === 0) {
        return document(head);
    }
    return document({ ...head, blocks: blocks(tilesOf(read), [rowOf(read)]) });
}

// invariant: the presenter of every machine folds each row of the scope into a row of "By machine", in the order of
// the scope: a machine read is its own row; one that was never sampled says so; one that could not be read says why,
// marked "Not read", and holds no figure. The tiles are the figures of the first machine read, the one the tree lists
// first, which the page says, and no tile adds machines together.
export function every(scoped: string): Document {
    const read = strict(scoped, scopedActivity);
    let picked = spanOf(read.span ?? '');
    const options: Option[] = [option({ id: everywhere, label: everyLabel })];
    const rows: (readonly Cell[])[] = [];
    let held: readonly Tile[] | undefined;
    let first = '';
    for (const each of read.rows) {
        options.push(option({ id: each.target, label: each.target }));
        const { answer } = each;
        if (answer === undefined) {
            rows.push(unread(each.target, each.missed?.why ?? 'not read'));
            continue;
        }
        picked = spanOf(answer.span);
        if (answer.samples.length === 0) {
            rows.push(unread(each.target, 'never sampled'));
            continue;
        }
        rows.push(rowOf(answer));
        if (held === undefined) {
            held = tilesOf(answer);
            first = each.target;
        }
    }
    const scope = read.scope === everywhere ? everyLabel : read.scope;
    const figures = read.scope === everywhere && first !== '' ? ` · the figures of ${first}` : '';
    const head = {
        none,
        says: `${scope}${figures} · last ${picked.label}`,
        scope: pick({ options, picked: read.scope }),
        span: pick({ options: [...spans], picked: picked.id }),
    };
    return read.rows.length === 0
        ? document(head)
        : document({ ...head, blocks: blocks(held, rows) });
}
