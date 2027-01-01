import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { sealed } from '../../deadline.ts';
import type { Line } from '../../deadline.ts';
import type { Heard, Timer, Transport, Word } from '../../watched.ts';

// value: a transport a proof both hands to the window and calls itself, which no module of the window can.
export type Lined = Line & Transport;
export const lined = (transport: Transport): Lined => Object.assign(transport, sealed(transport));

const WATCH = 'facts.watch';

// value: the calls asked of an engine that holds each until a proof tells it what to say.
type Held = {
    readonly call: string;
    readonly hung: () => boolean;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

export function holding(): {
    readonly asked: Held[];
    readonly of: (call: string) => Held[];
    readonly transport: Lined;
} {
    const asked: Held[] = [];
    // value: the one watch of the facts is held apart: it follows what was asked, and asks nothing of its own.
    const watches: Held[] = [];
    return {
        asked,
        of: (call) => (call === WATCH ? watches : asked.filter((one) => one.call === call)),
        transport: lined((call, input, tell, word) => {
            let hung = false;
            (call === WATCH ? watches : asked).push({ call, hung: () => hung, input, tell, word });
            return () => {
                hung = true;
            };
        }),
    };
}

// value: a window a proof hides and shows.
export function eyes() {
    let isSeen = true;
    const all = new Set<(seen: boolean) => void>();
    return {
        see: (seen: boolean) => {
            isSeen = seen;
            for (const one of all) {
                one(seen);
            }
        },
        visibility: {
            current: () => isSeen,
            listen: (one: (seen: boolean) => void) => {
                all.add(one);
                return () => {
                    all.delete(one);
                };
            },
        },
    };
}

// value: a clock whose waits run only when a proof moves it.
export function clock(): Timer & { readonly pass: (ms: number) => void } {
    let at = 0;
    let waits: { at: number; run: () => void }[] = [];
    return {
        after: (ms, run) => {
            const wait = { at: at + ms, run };
            waits.push(wait);
            return () => {
                waits = waits.filter((one) => one !== wait);
            };
        },
        now: () => new Date(Date.parse('2026-12-13T10:00:00Z') + at),
        pass: (ms) => {
            at += ms;
            const due = waits.filter((one) => one.at <= at);
            waits = waits.filter((one) => one.at > at);
            for (const one of due) {
                one.run();
            }
        },
    };
}

export const line = (value: unknown): Heard => ({ kind: 'line', line: JSON.stringify(value) });
export const ABSENT: Heard = { at: '/x/engine.sock', kind: 'absent', said: 'no' };

// value: what the engine tells of a fact on the one watch of the window: its key, its revision, and when it was read.
type Tells = {
    readonly at?: number;
    readonly epoch?: string;
    readonly rev?: number;
    readonly stale?: boolean;
};
let revision = 0;
const isWanting = (input: unknown): input is { readonly want: readonly string[] } =>
    typeof input === 'object' && input !== null && 'want' in input && Array.isArray(input.want);

// value: the engine tells a change of one fact, on the watch the window opened last.
export async function changed(
    { of }: Pick<ReturnType<typeof holding>, 'of'>,
    call: string,
    said: Readonly<Record<string, unknown>>,
    options: Tells = {},
): Promise<void> {
    await Promise.resolve();
    const watch = of(WATCH).at(-1);
    if (watch !== undefined) {
        tellChange(watch, call, said, options);
    }
}

// value: a new watch can ask for a change that was still in flight on the one it replaced.
export function tellChange(
    { input, tell }: Pick<Held, 'input' | 'tell'>,
    call: string,
    said: Readonly<Record<string, unknown>>,
    { epoch = 'e1', rev, ...told }: Tells = {},
): void {
    const want = isWanting(input) ? input.want : [];
    revision += 1;
    const fact = { at: Infinity, key: call, rev: rev ?? revision, stale: false, ...told, ...said };
    const keys = want.map((one) => /"call":"(?<name>[^"]+)"/u.exec(one)?.groups?.name ?? one);
    tell(
        line({
            each: {
                epoch,
                facts: [{ ...fact, at: Math.min(fact.at, Number.MAX_SAFE_INTEGER) }],
                gone: [],
                keys,
                whole: false,
            },
        }),
    );
}

// value: the instant a proof's clock is at.
export const timeOf = ({ now }: ReturnType<typeof clock>): number => now?.().getTime() ?? 0;

export function heard<T>(follow: Follow<T>): Read<T>[] {
    const all: Read<T>[] = [];
    follow((read) => {
        all.push(read);
    });
    return all;
}

export function last<T>(reads: readonly Read<T>[]): Read<T> | undefined {
    return reads.at(-1);
}

export function valueOf<T>(read: Read<T> | undefined): T {
    if (read?.kind !== 'read') {
        throw new Error(`not read: ${read?.kind}`);
    }
    return read.value;
}

// value: what the engine answers of a Machinefile that holds nothing.
export const COMPOSED = {
    extends: [],
    file: 'web',
    others: [],
    packs: [],
    plugins: [],
    refused: [],
    writable: true,
};

export const FLEET = {
    machines: [
        { id: 'this-mac', kind: 'this-mac', name: 'this-mac', state: 'running', title: 'Mac mini' },
        { disk: 120, id: 'm1', name: 'domekitchen-linux', state: 'running' },
        { ephemeral: true, id: 'm2', name: 'tmp-bench9', state: 'stopped' },
    ],
};

// value: the last value a read told at once, which a proof requires.
export const readNow = <T>(follow: Follow<T>): T => valueOf(last(heard(follow)));
