import { ELSEWHERE_SAID, OLDER_SAID, STOPPED_SAID } from '../../../../application/fleet/read.ts';
import type { Follow, Pending } from '../../../../application/fleet/read.ts';
import { unreadOf } from '../unread.ts';
import { watched as whenAvailable } from '../watch.ts';
import type { Link, Told } from '../watched.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

// value: the instant a read was heard, on the clock of the link.
export const heardAt = (link: Link): number => link.timer.now?.().getTime() ?? Date.now();

// value: a read this engine knows no call for.
export const OLDER: Pending = {
    kind: 'unread',
    older: true,
    said: OLDER_SAID,
};

// value: what a refusal says of the read itself, by its code: a call this engine does not know, an extension that is not
// value: for the machine asked, or a machine that stopped before it answered.
export function settledBy(code: string): Pending | undefined {
    if (code === refusals.unknownCall) {
        return OLDER;
    }
    if (refusals.stopped.includes(code)) {
        return { elsewhere: true, kind: 'unread', said: STOPPED_SAID };
    }
    return code === refusals.elsewhere
        ? { elsewhere: true, kind: 'unread', said: ELSEWHERE_SAID }
        : undefined;
}

export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function textOf(value: unknown, key: string): string | undefined {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'string' ? held : undefined;
}

export const numberOf = (value: unknown, key: string): number | undefined => {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'number' && Number.isFinite(held) ? held : undefined;
};

export const boolOf = (value: unknown, key: string): boolean | undefined => {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'boolean' ? held : undefined;
};

export const listOf = (value: unknown, key: string): unknown =>
    isObject(value) ? value[key] : undefined;

// value: when a reading was taken, by the engine's own word, or else when its answer was heard.
// invariant: a time that is still to come is a clock that disagrees, never a reading younger than its answer.
export function takenAt(link: Link, answer: unknown): number {
    const now = heardAt(link);
    const at = Date.parse(textOf(answer, 'at') ?? '');
    return at <= now ? at : now;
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
};

export { whenAvailable };

export function askedOnce<T>(link: Link, asked: Asked<T>): Follow<T> {
    const { call, input = {}, read, what } = asked;
    return (heard) => {
        const answer = (told: Told) => {
            const value = told.kind === 'answer' ? read(told.answer) : undefined;
            if (value === undefined || told.kind !== 'answer') {
                const settled = told.kind === 'failure' ? settledBy(told.failure.code) : undefined;
                heard(settled ?? { kind: 'unread', said: unreadOf(told, what) });
            } else {
                heard({
                    at: takenAt(link, told.answer),
                    kept: false,
                    kind: 'read',
                    value,
                });
            }
        };
        return whenAvailable(link, { call, input, word: {} }, answer, { report: heard });
    };
}

// value: a read no engine call serves: answered at once with the value the source gives for it, asking nothing.
export function answered<T>(link: Link, value: T): Follow<T> {
    return (heard) => {
        heard({ at: heardAt(link), kept: false, kind: 'read', value });
        return () => undefined;
    };
}
