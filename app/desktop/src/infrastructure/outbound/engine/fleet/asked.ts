import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { bounded, oneRead } from '../deadline.ts';
import { why } from '../unread.ts';
import { whileVisible } from '../visible.ts';
import { NEXT_BREAK } from '../watched.ts';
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

// invariant: only an absent engine schedules a retry. Each attempt rechecks its target.
export function whenAvailable(
    link: Link,
    asked: Parameters<typeof oneRead>[1],
    heard: (told: Told) => void,
    {
        report,
        ready,
    }: {
        readonly report?: ((read: Pending) => void) | undefined;
        readonly ready?: () => boolean;
    } = {},
): () => void {
    const listen = oneRead(link.transport, asked);
    let finished = false;
    let delay = NEXT_BREAK;
    return whileVisible(link.visibility, () => {
        let wait: (() => void) | undefined;
        let hang: (() => void) | undefined;
        function ask(): void {
            if (finished) {
                return;
            }
            hang = bounded<Told | undefined>(
                link.timer,
                (answer, expire) => {
                    if (ready?.() === false) {
                        answer(undefined);
                        return () => undefined;
                    }
                    return listen(answer, expire);
                },
                (told) => {
                    if (told?.kind === 'absent') {
                        wait = link.timer.after(delay, ask);
                        delay = Math.min(60_000, delay * 2);
                    } else {
                        finished = true;
                    }
                    if (told !== undefined) {
                        heard(told);
                    }
                },
                { report },
            );
        }
        ask();
        return () => {
            wait?.();
            hang?.();
        };
    });
}

export function askedOnce<T>(link: Link, asked: Asked<T>): Follow<T> {
    const { call, input = {}, read, what } = asked;
    return (heard) =>
        whenAvailable(
            link,
            { call, input, word: {} },
            (told) => {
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
            },
            { report: heard },
        );
}

// value: a read no engine call serves: answered at once with the value the source gives for it, asking nothing.
export function answered<T>(link: Link, value: T): Follow<T> {
    return (heard) => {
        heard({ at: heardAt(link), kept: false, kind: 'read', value });
        return () => undefined;
    };
}
