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

// value: what names an item among its list: its id, or the words that stand for one.
function nameOf(item: unknown): unknown {
    return isHeld(item)
        ? ['id', 'port', 'label', 'name']
              .map((key): unknown => Reflect.get(item, key))
              .find((one) => one !== undefined)
        : undefined;
}

function reusedList(was: readonly unknown[], now: readonly unknown[]): readonly unknown[] {
    const held = new Map(was.map((one, at) => [nameOf(one) ?? at, one]));
    return now.map((one, at) => reused(held.get(nameOf(one) ?? at), one));
}

// invariant: a value read again is the one held before wherever it says the same, down to each row and each field, so
// invariant: what draws a part that did not change has nothing to draw again. What it says is always what was read.
export function reused<T>(was: unknown, now: T): T;
export function reused(was: unknown, now: unknown): unknown {
    if (alike(was, now)) {
        return was;
    }
    if (Array.isArray(was) && Array.isArray(now)) {
        return reusedList(was, now);
    }
    if (!isHeld(was) || !isHeld(now) || Object.getPrototypeOf(now) !== Object.prototype) {
        return now;
    }
    return Object.fromEntries(
        Object.entries(now).map(([key, one]) => [key, reused(Reflect.get(was, key), one)]),
    );
}
