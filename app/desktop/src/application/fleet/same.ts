import type { Device } from './model.ts';
import { isUnserved } from './read.ts';

const isHeld = (value: unknown): value is object => typeof value === 'object' && value !== null;

function alikeSets(was: ReadonlySet<unknown>, now: ReadonlySet<unknown>): boolean {
    return was.size === now.size && [...was].every((one) => now.has(one));
}

function alikeLists(was: readonly unknown[], now: readonly unknown[]): boolean {
    return was.length === now.length && was.every((one, at) => alike(one, now[at]));
}

function alikePlain(was: object, now: object): boolean {
    const plain = [was, now].every((one) => Object.getPrototypeOf(one) === Object.prototype);
    const keys = Object.keys(was);
    return (
        plain &&
        keys.length === Object.keys(now).length &&
        keys.every((key) => key in now && alike(Reflect.get(was, key), Reflect.get(now, key)))
    );
}

// value: whether two values say the same thing: the same words, the same rows in the same order. A function is itself
// value: alone, and so is anything that is neither a plain object, a list nor a set.
export function alike(was: unknown, now: unknown): boolean {
    if (Object.is(was, now)) {
        return true;
    }
    if (!isHeld(was) || !isHeld(now)) {
        return false;
    }
    if (Array.isArray(was) || Array.isArray(now)) {
        return Array.isArray(was) && Array.isArray(now) && alikeLists(was, now);
    }
    if (was instanceof Set || now instanceof Set) {
        return was instanceof Set && now instanceof Set && alikeSets(was, now);
    }
    return alikePlain(was, now);
}

// value: a value read again: the one held before when it says the same, so what draws it has nothing to draw again.
export const kept = <T>(was: T, now: T): T => (alike(was, now) ? was : now);

// invariant: a row that says the same is the row held before, by its id, and so is a list whose rows all are.
export function keptRows<T extends { readonly id: string }>(
    was: readonly T[],
    now: readonly T[],
): readonly T[] {
    const held = new Map(was.map((one) => [one.id, one]));
    const rows = now.map((one) => {
        const before = held.get(one.id);
        return before === undefined ? one : kept(before, one);
    });
    return kept(was, rows);
}

// invariant: a device one machine changed on is a new device whose other machines are the ones held before.
export function keptDevices(
    was: readonly Device[] | undefined,
    now: readonly Device[],
): readonly Device[] {
    const held = new Map(was?.map((one) => [one.id, one]));
    const devices = now.map((one) => {
        const before = held.get(one.id);
        return before === undefined || isUnserved(before.machines) || isUnserved(one.machines)
            ? one
            : { ...one, machines: keptRows(before.machines, one.machines) };
    });
    return was === undefined ? devices : keptRows(was, devices);
}
