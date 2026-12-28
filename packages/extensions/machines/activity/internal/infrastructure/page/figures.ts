import {
    amount,
    badge,
    gigabytes,
    machinePlace,
    measured as measures,
    megabytesASec,
    meter,
    named,
    ok,
    percent as percentUnit,
    plain,
    quantity,
    said,
    series,
    spark,
    text,
    thisMac,
    tile,
    warn,
} from '@spwn/core/extension';
import type { Cell, Quantity, Series, Tile } from '@spwn/core/extension';

import type { Activity, Rate, Size } from '../../../contract/activity.ts';

type Kind = {
    readonly mark: string;
    readonly nested: boolean;
    readonly says: string;
    readonly state: string;
};

// value: how a machine is marked and said in its row: this Mac by its system, at the top of the tree; a workspace on
// it by its system, nested under it.
const here: Kind = { mark: 'mac', nested: false, says: 'This Mac · macOS', state: 'Online' };

const kinds: ReadonlyMap<string, Kind> = new Map([
    [
        'linux',
        { mark: 'blue', nested: true, says: 'Linux workspace · on This Mac', state: 'Running' },
    ],
    [
        'macos',
        { mark: 'purple', nested: true, says: 'macOS workspace · on This Mac', state: 'Running' },
    ],
]);

const notRead = said({ words: 'Not read' });

const stopped = said({ words: 'Stopped' });

// value: a tile of a machine that was not read, which says so and holds no figure.
export function blank(title: string): Tile {
    return tile({ reads: notRead, title });
}

const titles = ['CPU', 'Memory', 'Disk', 'Network'] as const;

// value: the four tiles of a page with no machine read.
export function blanks(): readonly Tile[] {
    return titles.map(blank);
}

function percent(value: number): Quantity {
    return quantity({ unit: percentUnit, value });
}

// invariant: a size is said in gigabytes of 2^30 bytes, as a Mac says its memory, to a tenth.
function gigabytesOf(bytes: number): number {
    return Math.round((bytes / 2 ** 30) * 10) / 10;
}

function of(size: Size): Quantity {
    return quantity({
        of: gigabytesOf(size.total),
        unit: gigabytes,
        value: gigabytesOf(size.used),
    });
}

// invariant: a rate is drawn under the highest of its points, rounded up to a whole megabyte a second, never under one.
function ceiling(points: readonly number[]): number {
    return Math.max(1, ...points.map((point) => Math.ceil(point)));
}

// invariant: a series is drawn from two points or more; one point is no line.
function drawn(top: number, measure: number, points: readonly number[]): Series | undefined {
    return points.length < 2 ? undefined : series({ ceiling: top, measure, points: [...points] });
}

function lined(given: Tile, points: Series | undefined): Tile {
    return points === undefined ? given : tile({ ...given, series: points });
}

function busies(read: Activity): readonly number[] {
    return read.samples.flatMap((each) => (each.busy === undefined ? [] : [each.busy]));
}

function processorTile(read: Activity): Tile {
    if (read.now === undefined) {
        return blank('CPU');
    }
    const reads = measures({ amount: percent(read.now) });
    return lined(tile({ reads, title: 'CPU' }), drawn(100, 1, busies(read)));
}

function memoryTile(read: Activity): Tile {
    if (read.memory === undefined) {
        return blank('Memory');
    }
    const reads = measures({ amount: of(read.memory) });
    const points = read.samples.flatMap((each) =>
        each.memory === undefined ? [] : [gigabytesOf(each.memory.used)],
    );
    return lined(
        tile({ reads, title: 'Memory' }),
        drawn(gigabytesOf(read.memory.total), 2, points),
    );
}

function moved(
    read: Activity,
    shown: { readonly measure: number; readonly note: string; readonly title: string },
    last: number | undefined,
    pick: (rate: Rate) => number,
): Tile {
    if (read.written === undefined || read.received === undefined || last === undefined) {
        return blank(shown.title);
    }
    const points = read.rates.map(pick);
    const reads = measures({
        amount: quantity({ note: shown.note, unit: megabytesASec, value: last }),
    });
    return lined(
        tile({ reads, title: shown.title }),
        drawn(ceiling(points), shown.measure, points),
    );
}

// value: the four tiles of one machine read, sampled at least once.
export function tilesOf(read: Activity): readonly Tile[] {
    if (read.stopped === true) {
        return titles.map((title) => tile({ reads: stopped, title }));
    }
    return [
        processorTile(read),
        memoryTile(read),
        moved(
            read,
            { measure: 3, note: 'written', title: 'Disk' },
            read.written,
            (one) => one.written,
        ),
        moved(
            read,
            { measure: 4, note: 'in', title: 'Network' },
            read.received,
            (one) => one.received,
        ),
    ];
}

function unfigured(machine: string, says: string, shown: Kind | undefined): Cell[] {
    return [
        named({
            label: machine,
            mark: shown?.mark ?? '',
            nested: shown?.nested ?? false,
            opens: machinePlace(machine),
        }),
        text({ quiet: true, text: says }),
        text({ quiet: true, text: 'no point' }),
        text({ quiet: true, text: 'not read' }),
        badge({ text: 'Not read', tone: warn }),
    ];
}

// value: the row of a machine that was not read, and says why.
export function unread(machine: string, why: string): readonly Cell[] {
    return [
        named({ label: machine, mark: 'blue', opens: machinePlace(machine) }),
        text({ quiet: true, text: why }),
        text({ quiet: true, text: 'no point' }),
        text({ quiet: true, text: 'not read' }),
        badge({ text: 'Not read', tone: warn }),
    ];
}

// value: the row of one machine read, sampled at least once: its place, its kind, how busy it is and its memory, and
// its state when the last sample was read; one that is stopped holds no figure and says so.
export function rowOf(read: Activity): readonly Cell[] {
    const shown = read.machine === thisMac ? here : kinds.get(read.system ?? '');
    const row = unfigured(read.machine, shown?.says ?? 'not read', shown);
    return read.stopped === true ? stoppedRow(row) : figuredRow(read, row, shown?.state ?? '');
}

function stoppedRow(row: readonly Cell[]): readonly Cell[] {
    const none = text({ quiet: true, text: 'stopped' });
    return [...row.slice(0, 2), none, none, badge({ text: 'Stopped', tone: plain })];
}

function figuredRow(read: Activity, unfilled: readonly Cell[], state: string): readonly Cell[] {
    const row = [...unfilled];
    if (read.now !== undefined) {
        const busy = busies(read);
        const now = percent(read.now);
        row[2] =
            busy.length > 1
                ? spark({ amount: now, series: series({ ceiling: 100, measure: 1, points: busy }) })
                : amount({ amount: now });
    }
    if (read.memory !== undefined) {
        row[3] = meter({ amount: of(read.memory), measure: 2 });
    }
    if (read.samples.at(-1)?.busy !== undefined) {
        row[4] = badge({ text: state, tone: ok });
    }
    return row;
}
