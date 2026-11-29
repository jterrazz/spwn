import type { Action, Cell, Quantity, Series, Unit } from '../../../application/page/document.ts';

// value: how each unit is written beside its number; a count is written by the things it counts.
const SYMBOL: Readonly<Record<Unit, string>> = {
    count: '',
    GB: 'GB',
    MB: 'MB',
    'MB/s': 'MB/s',
    min: 'min',
    percent: '%',
};

// value: the data colours, in the order the measures of a page take them: the first measure is always the first
// value: colour, wherever it is drawn.
const COLOURS = ['blue', 'purple', 'teal', 'indigo'] as const;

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

/** The share of its whole a quantity is, out of a hundred; none of a quantity that has no whole. */
export function shared(amount: Quantity): number {
    if (amount.of === undefined || amount.of <= 0) {
        return 0;
    }
    return Math.min(100, Math.round((amount.value / amount.of) * 1000) / 10);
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

function counted(count: number, one: string, many: string): string {
    return `${String(count)} ${count === 1 ? one : many} ago`;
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
        : counted(Math.round(seconds / DAY), 'day', 'days');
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
