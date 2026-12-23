import type { Device, Machine } from '../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Timer } from '../../engine/watched.ts';
import { FIXED_NOW } from '../state.ts';

// value: a clock that moves only when a proof moves it, and what waits on it.
export type Clock = Timer & { readonly pass: (ms: number) => void };

type Wait = { readonly at: number; readonly run: () => void };

function due(waits: readonly Wait[], end: number): undefined | Wait {
    return waits.filter((one) => one.at <= end).toSorted((a, b) => a.at - b.at)[0];
}

export function clock(): Clock {
    let at = FIXED_NOW;
    let waits: Wait[] = [];
    return {
        after: (ms, run) => {
            const wait = { at: at + ms, run };
            waits.push(wait);
            return () => {
                waits = waits.filter((one) => one !== wait);
            };
        },
        now: () => new Date(at),
        pass: (ms) => {
            const end = at + ms;
            for (let next = due(waits, end); next !== undefined; next = due(waits, end)) {
                const { at: when, run } = next;
                const ran = next;
                waits = waits.filter((one) => one !== ran);
                at = when;
                run();
            }
            at = end;
        },
    };
}

// value: the last value a read told, once the source answered.
export function latest<T>(follow: Follow<T>): {
    readonly stop: () => void;
    readonly value: () => T;
} {
    let last: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        last = read;
    });
    return {
        stop,
        value: () => {
            if (last.kind !== 'read') {
                throw new Error(`no value read: ${last.kind}`);
            }
            return last.value;
        },
    };
}

export function value<T>(follow: Follow<T>): T {
    const read = latest(follow);
    read.stop();
    return read.value();
}

export const machinesOf = (devices: readonly Device[]): readonly Machine[] =>
    devices.flatMap((one) => servedOf(one.machines) ?? []);

// value: a value of the demo's recording read by its keys, none when it is not an object.
export function fieldsOf(held: unknown): Readonly<Record<string, unknown>> {
    return typeof held === 'object' && held !== null
        ? Object.fromEntries(Object.entries(held))
        : {};
}

// value: a value of the demo's recording with its percentages written the one way the window writes them.
export function tight(held: unknown): unknown {
    if (typeof held === 'string') {
        return held.replaceAll(/(?<=\d)[ \u00A0\u202F]%/gu, '%');
    }
    if (Array.isArray(held)) {
        return held.map((one: unknown) => tight(one));
    }
    return typeof held === 'object' && held !== null
        ? Object.fromEntries(Object.entries(held).map(([key, one]) => [key, tight(one)]))
        : held;
}

// value: the demo's values of each id named, read from one of its tables.
export const pick = (table: unknown, ids: readonly string[]): readonly unknown[] =>
    ids.map((id) => fieldsOf(table)[id] ?? null);

// value: the item of a list at its place, which a proof requires.
export function itemAt<T>(list: readonly T[], index: number): T {
    const one = list[index];
    if (one === undefined) {
        throw new Error(`nothing at ${index}`);
    }
    return one;
}
