import {
    amount,
    badge,
    document,
    everywhere,
    gigabytes,
    machinePlace,
    megabytesASec,
    measured as measures,
    meter,
    named,
    ok,
    option,
    percent as percentUnit,
    pick,
    quantity,
    said,
    series,
    spark,
    strict,
    table,
    text,
    thisMac,
    tile,
    tiles,
    warn,
    wire,
} from '@spwn/core/extension';
import type { Block, Cell, Document, Option, Quantity, Series, Tile } from '@spwn/core/extension';

import { activity } from '../contract/activity.ts';
import type { Activity, Size } from '../contract/activity.ts';

// value: the label each span is picked by, in the order the page offers them.
const spans: readonly Option[] = [
    option({ id: '6m', label: '6 min' }),
    option({ id: '1h', label: '1 h' }),
    option({ id: '24h', label: '24 h' }),
];

type Kind = { readonly mark: string; readonly nested: boolean; readonly says: string; readonly state: string };

// value: how a machine is marked and said in its row: this Mac by its system, at the top of the tree; a machine the
// released Spwn runs on it by its system, nested under it.
const here: Kind = { mark: 'mac', nested: false, says: 'This Mac · macOS', state: 'Online' };

const kinds: ReadonlyMap<string, Kind> = new Map([
    ['linux', { mark: 'blue', nested: true, says: 'Linux workspace · on This Mac', state: 'Running' }],
    ['macos', { mark: 'purple', nested: true, says: 'macOS workspace · on This Mac', state: 'Running' }],
]);

const scopedActivity = wire.document('', {
    rows: wire.list(
        wire.document('', {
            answer: wire.sometimes(activity),
            missed: wire.sometimes(
                wire.document('', { code: wire.sometimes(wire.text()), why: wire.text() }),
            ),
            target: wire.text(),
        }),
    ),
    scope: wire.text(),
});

// value: the option of the span read, six minutes when none of them is.
function spanOf(id: string): Option {
    return spans.find((span) => span.id === id) ?? option({ id: '6m', label: '6 min' });
}

// value: the words of the scope that holds every machine, as the page offers it.
const everyLabel = 'All machines';

const none = 'What a machine reports appears here as soon as it does.';

function percent(value: number): Quantity {
    return quantity({ unit: percentUnit, value });
}

// invariant: a size is said in gigabytes of 2^30 bytes, as a Mac says its memory, to a tenth.
function gigabytesOf(bytes: number): number {
    return Math.round((bytes / 2 ** 30) * 10) / 10;
}

function of(size: Size): Quantity {
    return quantity({ of: gigabytesOf(size.total), unit: gigabytes, value: gigabytesOf(size.used) });
}

// invariant: a rate is drawn under the highest of its points, rounded up to a whole megabyte a second, never under one.
function ceiling(points: readonly number[]): number {
    return Math.max(1, ...points.map((point) => Math.ceil(point)));
}

// invariant: a series is drawn from two points or more; one point is no line.
function drawn(top: number, measure: number, points: readonly number[]): Series | undefined {
    return points.length < 2 ? undefined : series({ ceiling: top, measure, points: [...points] });
}

function unread(machine: string, why: string): readonly Cell[] {
    return [
        named({ label: machine, mark: 'blue', opens: machinePlace(machine) }),
        text({ quiet: true, text: why }),
        text({ quiet: true, text: 'no point' }),
        text({ quiet: true, text: 'not read' }),
        badge({ text: 'Not read', tone: warn }),
    ];
}

// invariant: with no machine read, the four tiles are said "Not read", never a zero.
function blocks(held: readonly Tile[] | undefined, rows: readonly (readonly Cell[])[]): readonly Block[] {
    const notRead = said({ words: 'Not read' });
    return [
        tiles({
            tiles: held ?? [
                tile({ reads: notRead, title: 'CPU' }),
                tile({ reads: notRead, title: 'Memory' }),
                tile({ reads: notRead, title: 'Disk' }),
                tile({ reads: notRead, title: 'Network' }),
            ],
        }),
        table({
            columns: ['Machine', 'Kind', 'CPU', 'Memory', 'State'],
            none: 'No Mac is listed.',
            rows: rows.map((row) => [...row]),
            title: 'By machine',
        }),
        table({
            columns: ['Process', 'Machine', 'CPU', 'Memory'],
            none: 'No process is listed.',
            rows: [],
            title: 'Busiest',
        }),
    ];
}

function withSeries(given: Tile, points: Series | undefined): Tile {
    return points === undefined ? given : tile({ ...given, series: points });
}

// value: the four tiles and the row of one machine read, sampled at least once.
function measured(read: Activity): { readonly row: readonly Cell[]; readonly tiles: readonly Tile[] } {
    const busy: number[] = [];
    const memory: number[] = [];
    for (const each of read.samples) {
        if (each.busy !== undefined && each.memory !== undefined) {
            busy.push(each.busy);
            memory.push(gigabytesOf(each.memory.used));
        }
    }
    const written = read.rates.map((one) => one.written);
    const received = read.rates.map((one) => one.received);
    const notRead = said({ words: 'Not read' });
    let cpu = tile({ reads: notRead, title: 'CPU' });
    let mem = tile({ reads: notRead, title: 'Memory' });
    let disk = tile({ reads: notRead, title: 'Disk' });
    let network = tile({ reads: notRead, title: 'Network' });
    const shown = read.machine === thisMac ? here : kinds.get(read.system ?? '');
    const row: Cell[] = [
        named({
            label: read.machine,
            mark: shown?.mark ?? '',
            nested: shown?.nested ?? false,
            opens: machinePlace(read.machine),
        }),
        text({ quiet: true, text: shown?.says ?? 'not read' }),
        text({ quiet: true, text: 'no point' }),
        text({ quiet: true, text: 'not read' }),
        badge({ text: 'Not read', tone: warn }),
    ];
    if (read.now !== undefined && read.memory !== undefined) {
        cpu = withSeries(
            tile({ reads: measures({ amount: percent(read.now) }), title: 'CPU' }),
            drawn(100, 1, busy),
        );
        mem = withSeries(
            tile({ reads: measures({ amount: of(read.memory) }), title: 'Memory' }),
            drawn(gigabytesOf(read.memory.total), 2, memory),
        );
        row[2] =
            busy.length > 1
                ? spark({ amount: percent(read.now), series: series({ ceiling: 100, measure: 1, points: busy }) })
                : amount({ amount: percent(read.now) });
        row[3] = meter({ amount: of(read.memory), measure: 2 });
    }
    if (read.written !== undefined && read.received !== undefined) {
        disk = withSeries(
            tile({
                reads: measures({
                    amount: quantity({ note: 'written', unit: megabytesASec, value: read.written }),
                }),
                title: 'Disk',
            }),
            drawn(ceiling(written), 3, written),
        );
        network = withSeries(
            tile({
                reads: measures({
                    amount: quantity({ note: 'in', unit: megabytesASec, value: read.received }),
                }),
                title: 'Network',
            }),
            drawn(ceiling(received), 4, received),
        );
    }
    if (read.samples.at(-1)?.busy !== undefined) {
        row[4] = badge({ text: shown?.state ?? '', tone: ok });
    }
    return { row, tiles: [cpu, mem, disk, network] };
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
    const shown = measured(read);
    return document({ ...head, blocks: blocks(shown.tiles, [shown.row]) });
}

// invariant: the presenter of every machine folds each row of the scope into a row of "By machine", in the order of
// the scope: a machine read is its own row; one that was never sampled says so; one that could not be read says why,
// marked "Not read", and holds no figure. The tiles are the figures of the first machine read, the one the tree lists
// first, which the page says, and no tile adds machines together.
export function every(scoped: string): Document {
    const read = strict(scoped, scopedActivity);
    let picked = spans[0] ?? option({ id: '6m', label: '6 min' });
    const options: Option[] = [option({ id: everywhere, label: everyLabel })];
    const rows: (readonly Cell[])[] = [];
    let held: readonly Tile[] | undefined;
    let first = '';
    for (const each of read.rows) {
        options.push(option({ id: each.target, label: each.target }));
        const { answer } = each;
        if (answer === undefined) {
            rows.push(unread(each.target, each.missed?.why ?? 'not read'));
        } else if (answer.samples.length === 0) {
            picked = spanOf(answer.span);
            rows.push(unread(each.target, 'never sampled'));
        } else {
            picked = spanOf(answer.span);
            const shown = measured(answer);
            rows.push(shown.row);
            if (held === undefined) {
                held = shown.tiles;
                first = each.target;
            }
        }
    }
    let says = `${read.scope} · last ${picked.label}`;
    if (read.scope === everywhere) {
        says =
            first === ''
                ? `${everyLabel} · last ${picked.label}`
                : `${everyLabel} · the figures of ${first} · last ${picked.label}`;
    }
    const head = {
        none,
        says,
        scope: pick({ options, picked: read.scope }),
        span: pick({ options: [...spans], picked: picked.id }),
    };
    return read.rows.length === 0 ? document(head) : document({ ...head, blocks: blocks(held, rows) });
}
