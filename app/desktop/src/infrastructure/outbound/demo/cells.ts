import type {
    Action,
    Asks,
    Cell,
    Quantity,
    Series,
    Tile,
    Tone,
    Written,
} from '@spwn/core/extension/display';

// value: how the reference draws a series it has no reading for: a number walked from a seed, each point between 16
// value: and 96 out of a hundred of its ceiling. The demo holds the same seeds, so its bars are the
// value: reference's own.
const WALK = { add: 17, floor: 16, modulo: 101, scale: 0.8, times: 73 } as const;

// value: the points of a tile's series, and of the short one a row holds.
const LONG = 24;
const SHORT = 12;

// value: the instant every page of the demo was read at, and every age it says is counted from.
export const READ = '2026-11-29T18:00:00.000Z';

/** The instant so many minutes before the demo was read. */
export function ago(minutes: number): string {
    return new Date(Date.parse(READ) - minutes * 60_000).toISOString();
}

/**
 * The series of a seed: `points` values of a measure, each a share of the `ceiling` the reference walks from the
 * seed.
 */
export function series(
    seed: number,
    points: number,
    drawn: { readonly ceiling: number; readonly measure: number },
): Series {
    const walked: number[] = [];
    let at = seed;
    for (let place = 0; place < points; place += 1) {
        at = (at * WALK.times + WALK.add) % WALK.modulo;
        walked.push(((WALK.floor + Math.round(at * WALK.scale)) * drawn.ceiling) / 100);
    }
    return { ceiling: drawn.ceiling, measure: drawn.measure, points: walked };
}

/** A share of a hundred. */
export function percent(value: number): Quantity {
    return { unit: 'percent', value };
}

/** A size in gigabytes, of a whole when it has one. */
export function gigabytes(value: number, of?: number, note?: string): Quantity {
    return {
        unit: 'GB',
        value,
        ...(of === undefined ? {} : { of }),
        ...(note === undefined ? {} : { note }),
    };
}

/** A count of things, of a whole when it has one, with the word said of it. */
export function count(
    value: number,
    said: { readonly note?: string; readonly of?: number; readonly things?: string } = {},
): Quantity {
    return { unit: 'count', value, ...said };
}

/**
 * A button that makes a call of the program, on a target when it has one, with its arguments and what it asks of
 * the owner first, which is nothing unless it is said.
 */
export function call(
    label: string,
    name: string,
    made: {
        readonly arguments?: Readonly<Record<string, string>>;
        readonly asks?: Asks;
        readonly target?: string;
        readonly waits?: string;
        readonly weight?: Action['weight'];
    } = {},
): Action {
    return {
        asks: made.asks ?? { kind: 'none' },
        call: name,
        kind: 'call',
        label,
        weight: made.weight ?? 'plain',
        ...(made.arguments === undefined ? {} : { arguments: made.arguments }),
        ...(made.target === undefined ? {} : { target: made.target }),
        ...(made.waits === undefined ? {} : { waits: made.waits }),
    };
}

/** A button that opens a page. */
export function opening(label: string, page: string, weight: Action['weight'] = 'plain'): Action {
    return { kind: 'open', label, page, weight };
}

/** A file, a line of it at a time, as it is written: each line plain. */
export function lines(text: string): Written[] {
    return text.split('\n').map((line) => ({ change: 'plain', text: line }));
}

/** A Mac or anything known by an icon, and the page its row opens when it has one. */
export function marked(mark: string, label: string, opens?: string): Cell {
    return { kind: 'named', label, mark, nested: false, ...(opens === undefined ? {} : { opens }) };
}

/** A machine, known by its colour, and the page its row opens when it has one. */
export function dotted(colour: string, label: string, opens?: string): Cell {
    return {
        kind: 'named',
        label,
        mark: colour,
        nested: true,
        ...(opens === undefined ? {} : { opens }),
    };
}

/** Words said beside what matters. */
export function quiet(text: string): Cell {
    return { kind: 'text', quiet: true, text };
}

/** Words that matter. */
export function plain(text: string): Cell {
    return { kind: 'text', quiet: false, text };
}

/** Words under a tone. */
export function badge(tone: Tone, text: string): Cell {
    return { kind: 'badge', text, tone };
}

/** A number in its unit. */
export function amount(of: Quantity): Cell {
    return { amount: of, kind: 'amount' };
}

/** A share of a hundred beside its short series, the first measure of its page. */
export function spark(seed: number, value: number): Cell {
    return {
        amount: percent(value),
        kind: 'spark',
        series: series(seed, SHORT, { ceiling: 100, measure: 1 }),
    };
}

/** A size drawn as its share of its whole, the second measure of its page. */
export function meter(value: number, of: number): Cell {
    return { amount: gigabytes(value, of), kind: 'meter', measure: 2 };
}

/** A small button at the end of a row. */
export function pressed(action: Action): Cell {
    return { action, kind: 'action' };
}

/** A tile that reads a number, with the seed, the ceiling and the measure of its series when it draws one. */
export function tile(
    title: string,
    reads: Quantity,
    drawn?: { readonly ceiling: number; readonly measure: number; readonly seed: number },
): Tile {
    return {
        line: '',
        reads: { amount: reads, kind: 'amount' },
        ...(drawn === undefined ? {} : { series: series(drawn.seed, LONG, drawn) }),
        title,
    };
}
