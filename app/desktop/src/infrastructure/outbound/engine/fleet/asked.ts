import type { Follow, Read } from '../../../../application/fleet/read.ts';
import { why } from '../unread.ts';
import { whileVisible } from '../visible.ts';
import { AWAY_BREAK, heardOnce, NEXT_BREAK } from '../watched.ts';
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
    readonly at?: (answer: unknown) => number;
};

// invariant: retry only while the engine is absent. Once reached, even a refusal ends the read.
export function whenAvailable(
    link: Link,
    asked: Parameters<typeof heardOnce>[1],
    heard: (told: Told) => void,
    ready?: () => boolean,
): () => void {
    let wait: (() => void) | undefined;
    let hang: (() => void) | undefined;
    let finished = false;
    let delay = NEXT_BREAK;
    const ask = (): void => {
        if (finished || ready?.() === false) {
            return;
        }
        hang = heardOnce(link.transport, asked, (told) => {
            if (told.kind === 'absent') {
                wait = link.timer.after(delay, ask);
                delay = Math.min(AWAY_BREAK, delay * 2);
            } else {
                finished = true;
            }
            heard(told);
        });
    };
    return whileVisible(link.visibility, () => {
        ask();
        return () => {
            wait?.();
            hang?.();
        };
    });
}

export function askedOnce<T>(link: Link, asked: Asked<T>): Follow<T> {
    const { call, input = {}, read, what } = asked;
    return (heard) => {
        heard({ kind: 'waiting' });
        return whenAvailable(link, { call, input, word: {} }, (told) => {
            const value = told.kind === 'answer' ? read(told.answer) : undefined;
            const said: Read<T> =
                value === undefined
                    ? { kind: 'unread', said: unreadOf(told, what) }
                    : {
                          at:
                              (told.kind === 'answer' ? asked.at?.(told.answer) : undefined) ??
                              heardAt(link),
                          kept: false,
                          kind: 'read',
                          value,
                      };
            heard(said);
        });
    };
}

// value: a read no engine call serves: answered at once with the value the source gives for it, asking nothing.
export function answered<T>(link: Link, value: T): Follow<T> {
    return (heard) => {
        heard({ at: heardAt(link), kept: false, kind: 'read', value });
        return () => undefined;
    };
}
