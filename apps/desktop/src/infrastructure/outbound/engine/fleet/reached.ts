import type { Reach } from '../../../../application/fleet/model.ts';
import { request } from '../deadline.ts';
import type { Link, Told } from '../watched.ts';
import { boolOf, heardAt, takenAt, textOf } from './asked.ts';

// value: how long an answer of a linked Mac stands before a page that opens asks it again.
const STANDS = 60_000;

const unsent = (): void => undefined;

// value: what is known of a linked Mac: whether it answered the last time it was asked, the build it runs, and when it
// value: last answered this window. Nothing is known of one that was never asked, or whose question got no answer.
export type Met = {
    readonly reach?: Reach;
    readonly seen?: number;
    readonly version?: string;
};

export type Reaching = {
    readonly heard: (changed: () => void) => () => void;
    readonly keep: (names: readonly string[] | undefined) => void;
    readonly look: (names: readonly string[]) => void;
    readonly met: ReadonlyMap<string, Met>;
    readonly tried: (name: string, answered: boolean) => void;
};

function metOf(link: Link, told: Told, last: Met | undefined): Met {
    const seen = last?.seen === undefined ? {} : { seen: last.seen };
    const answers = told.kind === 'answer' ? boolOf(told.answer, 'answers') : undefined;
    if (told.kind !== 'answer' || answers === undefined) {
        return seen;
    }
    if (!answers) {
        return { ...seen, reach: 'away' };
    }
    const build = textOf(told.answer, 'build') ?? '';
    return {
        reach: 'ok',
        seen: takenAt(link, told.answer),
        ...(build === '' ? {} : { version: build }),
    };
}

// invariant: a person's own question says whether it answered and no version, so the last one known stands.
function pressedOf(answered: boolean, at: number, last: Met = {}): Met {
    const { reach: _, version, ...seen } = last;
    if (!answered) {
        return { ...seen, reach: 'away' };
    }
    return { reach: 'ok', seen: at, ...(version === undefined ? {} : { version }) };
}

// invariant: a question ends once: with its answer, or at the limit of a read, where it is let go.
function dialled(link: Link, name: string, over: (told: Told) => void): () => void {
    return request(link, { call: 'devices.reach', input: { device: name } }, over, {
        expired: (said) => {
            over({ kind: 'lost', said });
        },
    });
}

type Question = { stop: () => void };

function drop(asking: Map<string, Question>, name: string): void {
    asking.get(name)?.stop();
    asking.delete(name);
}

// invariant: asking a linked Mac dials it over SSH. It is asked when a page about it opens or its person tries again,
// invariant: once at a time, never in a loop, and it holds no page: a question past its limit leaves it unknown.
export function reachingOf(link: Link): Reaching {
    const met = new Map<string, Met>();
    const asking = new Map<string, Question>();
    const asked = new Map<string, number>();
    const listeners = new Set<() => void>();
    const { waits: _, ...quiet } = link;
    const tell = (): void => {
        for (const changed of listeners) {
            changed();
        }
    };
    function ask(name: string): void {
        // invariant: held before it is sent, since an answer that comes at once lets it go.
        const question: Question = { stop: unsent };
        asking.set(name, question);
        question.stop = dialled(quiet, name, (told) => {
            asking.delete(name);
            asked.set(name, heardAt(link));
            met.set(name, metOf(link, told, met.get(name)));
            tell();
        });
    }
    return {
        heard: (changed) => {
            listeners.add(changed);
            return () => {
                listeners.delete(changed);
            };
        },
        keep: (names) => {
            for (const name of [...met.keys(), ...asking.keys()]) {
                if (names?.includes(name) === false) {
                    drop(asking, name);
                    asked.delete(name);
                    met.delete(name);
                }
            }
        },
        look: (names) => {
            for (const name of names) {
                const at = asked.get(name);
                if (!asking.has(name) && (at === undefined || heardAt(link) - at >= STANDS)) {
                    ask(name);
                }
            }
        },
        met,
        tried: (name, answered) => {
            drop(asking, name);
            met.set(name, pressedOf(answered, heardAt(link), met.get(name)));
            if (!answered) {
                asked.set(name, heardAt(link));
            }
            tell();
        },
    };
}
