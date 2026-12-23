import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { sealed } from '../../deadline.ts';
import type { Line } from '../../deadline.ts';
import type { Heard, Timer, Transport, Word } from '../../watched.ts';

// value: a transport a proof both hands to the window and calls itself, which no module of the window can.
export type Lined = Line & Transport;
export const lined = (transport: Transport): Lined => Object.assign(transport, sealed(transport));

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
    return {
        asked,
        of: (call) => asked.filter((one) => one.call === call),
        transport: lined((call, input, tell, word) => {
            let hung = false;
            asked.push({ call, hung: () => hung, input, tell, word });
            return () => {
                hung = true;
            };
        }),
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

export const FLEET = {
    machines: [
        { id: 'this-mac', kind: 'this-mac', name: 'this-mac', state: 'running', title: 'Mac mini' },
        { disk: 120, id: 'm1', name: 'domekitchen-linux', state: 'running' },
        { ephemeral: true, id: 'm2', name: 'tmp-bench9', state: 'stopped' },
    ],
};

// value: the last value a read told at once, which a proof requires.
export const readNow = <T>(follow: Follow<T>): T => valueOf(last(heard(follow)));
