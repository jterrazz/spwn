import type { Follow, Pending } from '../../../../application/fleet/read.ts';
import { why } from '../unread.ts';
import { watched as whenAvailable } from '../watch.ts';
import type { Link, Told } from '../watched.ts';

// value: the instant a read was heard, on the clock of the link.
export const heardAt = (link: Link): number => link.timer.now?.().getTime() ?? Date.now();

// invariant: what the window says of an engine that does not answer: never the system's words of a socket not found.
export function unreadOf(told: Told, what: string): string {
    return told.kind === 'absent' ? 'no engine answers' : why(told, what);
}

export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function textOf(value: unknown, key: string): string | undefined {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'string' ? held : undefined;
}

// value: every item of a list read, or none when one item cannot be read: a list is never drawn with a gap.
export function everyOf<T>(
    value: unknown,
    read: (item: unknown) => T | undefined,
): readonly T[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const items = value.map((item: unknown) => read(item));
    const kept = items.filter((item): item is T => item !== undefined);
    return kept.length === items.length ? kept : undefined;
}

// value: a call asked for a read: its name and input, how its answer is read, and what it reads, for the sentence
// value: of a read that breaks.
export type Asked<T> = {
    readonly call: string;
    readonly input?: Readonly<Record<string, unknown>>;
    readonly read: (answer: unknown) => T | undefined;
    readonly what: string;
    readonly every?: number;
    readonly at?: (answer: unknown) => number;
};

export { whenAvailable };

export function askedOnce<T>(link: Link, asked: Asked<T>): Follow<T> {
    const { call, input = {}, read, what, every, at } = asked;
    return (heard) => {
        let held = false;
        const answer = (told: Told) => {
            const value = told.kind === 'answer' ? read(told.answer) : undefined;
            held = value !== undefined && every !== undefined;
            if (value === undefined || told.kind !== 'answer') {
                heard({ kind: 'unread', said: unreadOf(told, what) });
            } else {
                heard({ at: at?.(told.answer) ?? heardAt(link), kept: false, kind: 'read', value });
            }
        };
        // invariant: a poll in time leaves the dated answer before it in place; a slow one withdraws it.
        const report = (wait: Pending) => {
            if (!held || wait.retry) {
                held = false;
                heard(wait);
            }
        };
        return whenAvailable(link, { call, input, word: {} }, answer, { report, every, at });
    };
}

// value: a read no engine call serves: answered at once with the value the source gives for it, asking nothing.
export function answered<T>(link: Link, value: T): Follow<T> {
    return (heard) => {
        heard({ at: heardAt(link), kept: false, kind: 'read', value });
        return () => undefined;
    };
}
