import type {
    Action,
    Cell,
    Preview,
    Quantity,
    Reading,
    Series,
    Unit,
    Written,
} from '@spwn/core/extension/display';

import type { Confirmed } from '../../../application/gateway/engine.ts';

// value: how each unit is written beside its number; a count is written by the things it counts.
const SYMBOL: Readonly<Record<Unit, string>> = {
    B: 'B',
    cores: 'cores',
    count: '',
    days: 'days',
    GB: 'GB',
    h: 'h',
    KB: 'KB',
    MB: 'MB',
    'MB/s': 'MB/s',
    min: 'min',
    ms: 'ms',
    percent: '%',
    s: 's',
    TB: 'TB',
};

// value: the data colours, in the order the measures of a page take them: the first measure is always the first
// value: colour, wherever it is drawn.
const COLOURS = ['blue', 'purple', 'teal', 'indigo', 'pink', 'sky', 'lilac', 'slate'] as const;

/** The data colour of a measure, counted from one. */
export function coloured(measure: number): string {
    return COLOURS[(Math.max(1, measure) - 1) % COLOURS.length] ?? COLOURS[0];
}

/** The number of a quantity, as it is read. */
export function figured(amount: Quantity): string {
    return String(amount.value);
}

// invariant: what is said beside a number is formed here and nowhere else: the whole it is a part of, its unit or
// invariant: the things it counts, then the engine's one word, after a dot when a whole stands before it.
export function united(amount: Quantity): string {
    const noun = amount.unit === 'count' ? (amount.things ?? '') : SYMBOL[amount.unit];
    const whole = amount.of === undefined ? noun : `of ${String(amount.of)} ${noun}`.trim();
    if (amount.note === undefined) {
        return whole;
    }
    if (whole === '') {
        return amount.note;
    }
    return amount.of === undefined ? `${whole} ${amount.note}` : `${whole} · ${amount.note}`;
}

/** A quantity in one piece, as a cell says it: "38 %", "21.4 GB". */
export function amounted(amount: Quantity): string {
    const noun = amount.unit === 'count' ? (amount.things ?? '') : SYMBOL[amount.unit];
    return `${figured(amount)} ${noun}`.trim();
}

/** A quantity with the whole it is a part of, as a fact says it: "41 of 64 GB"; in one piece when it has none. */
export function parted(amount: Quantity): string {
    if (amount.of === undefined) {
        return amounted(amount);
    }
    const noun = amount.unit === 'count' ? (amount.things ?? '') : SYMBOL[amount.unit];
    return `${figured(amount)} of ${String(amount.of)} ${noun}`.trim();
}

/** What a reading says in one piece: its number with its whole, or the words the engine said. */
export function reading(reads: Reading): string {
    if (reads.kind === 'amount') {
        return parted(reads.amount);
    }
    return [reads.figure, reads.words]
        .filter((word) => word !== undefined && word !== '')
        .join(' ');
}

// value: what a line of a file sets: the space it starts with, then the key before its first colon.
const SETS = /^(?<lead>\s*)(?<key>[\w-]+)(?<rest>:.*)$/u;

/** A line of a file cut for its drawing: its lead, the key it sets when it sets one, and the rest. */
export function keyed(line: Written): {
    readonly change: Written['change'];
    readonly key: string | undefined;
    readonly lead: string;
    readonly rest: string;
} {
    const cut = line.change === 'plain' ? SETS.exec(line.text)?.groups : undefined;
    return cut === undefined
        ? { change: line.change, key: undefined, lead: '', rest: line.text }
        : { change: line.change, key: cut.key, lead: cut.lead ?? '', rest: cut.rest ?? '' };
}

/** The share of its whole a quantity is, a whole number out of a hundred; none of a quantity that has no whole. */
export function shared(amount: Quantity): number {
    if (amount.of === undefined || amount.of <= 0) {
        return 0;
    }
    return Math.min(100, Math.round((amount.value / amount.of) * 100));
}

/** The points of a series as bars: each its share of the ceiling, out of a hundred. */
export function barred(series: Series): number[] {
    const ceiling = series.ceiling > 0 ? series.ceiling : 1;
    return series.points.map((point) =>
        Math.max(0, Math.min(100, Math.round((point / ceiling) * 1000) / 10)),
    );
}

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

/** A length of time, as it is read: seconds, minutes or hours, whichever says it in a small number. */
export function lasted(seconds: number): string {
    if (seconds < MINUTE) {
        return `${String(Math.round(seconds))} s`;
    }
    return seconds < HOUR
        ? `${String(Math.round(seconds / MINUTE))} min`
        : `${String(Math.round(seconds / HOUR))} h`;
}

function days(count: number): string {
    return count === 1 ? 'yesterday' : `${String(count)} days ago`;
}

// invariant: an age is counted from the instant the page was read, never from the clock of the window: a page is
// invariant: not drawn again as time passes, and what it says stays true of the moment it was read. With no such
// invariant: instant, or one of the two unreadable, the instant is said as the engine wrote it.
export function aged(at: string, read: string | undefined): string {
    const [then, now] = [Date.parse(at), Date.parse(read ?? '')];
    if (Number.isNaN(then) || Number.isNaN(now)) {
        return at;
    }
    const seconds = Math.max(0, Math.round((now - then) / 1000));
    if (seconds < MINUTE) {
        return 'now';
    }
    if (seconds < HOUR) {
        return `${String(Math.round(seconds / MINUTE))} min ago`;
    }
    return seconds < DAY
        ? `${String(Math.round(seconds / HOUR))} h ago`
        : days(Math.round(seconds / DAY));
}

/** What a card shows of its thing in a well: its state at rest, its last screen, or its series. */
export type Welled = Extract<Preview, { readonly kind: 'rest' | 'screen' | 'series' }>;

/**
 * What is said over the preview of a card: what is measured and over how long, when a screen was last seen, or the
 * state a thing rests in, since when, and what the engine says of it.
 */
export function previewed(preview: Welled, at: string | undefined): string {
    switch (preview.kind) {
        case 'rest': {
            return `${preview.state} ${aged(preview.at, at)} · ${preview.says}`;
        }
        case 'screen': {
            return `Last screen · ${aged(preview.at, at)}`;
        }
        case 'series': {
            return `${preview.measured} · last ${lasted(preview.span)}`;
        }
    }
}

// invariant: a column ends at the right of its place when it holds numbers or buttons, which is read from what its
// invariant: first row holds: nobody declares it.
export function ended(cell: Cell | undefined): boolean {
    return (
        cell?.kind === 'action' ||
        cell?.kind === 'amount' ||
        cell?.kind === 'meter' ||
        cell?.kind === 'spark'
    );
}

/** The name a declared button is known by while its call is made: its call and what it is made on. */
export function called(action: Action): string {
    return action.kind === 'open' ? `open:${action.page}` : `${action.call}:${action.target ?? ''}`;
}

// invariant: the arguments a call is made with are its button's, and, when it asks a name and is made on nothing
// invariant: named, the name typed, under the input it asks, and what its sheet asked beside it, each under its
// invariant: input: there they are values of the call, not a confirmation; a name typed again leaves its first typing
// invariant: under the input, and the second is only the word.
export function given(
    action: Extract<Action, { readonly kind: 'call' }>,
    confirmed: Confirmed,
): Readonly<Record<string, string>> {
    return action.asks.kind === 'name' && action.target === undefined && confirmed.kind === 'name'
        ? { ...action.arguments, [action.asks.input]: confirmed.name, ...confirmed.also }
        : { ...action.arguments };
}
