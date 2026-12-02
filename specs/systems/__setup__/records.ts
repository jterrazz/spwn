// invariant: a record of the state is an object with no prototype, each entry its own, so a built-in name
// (`constructor`, `__proto__`, `toString`) is no entry, and a key `__proto__` is a key like any other.

function record<T>(entries: Iterable<readonly [string, T]>): Record<string, T> {
    const made = Object.fromEntries<T>([]);
    Object.setPrototypeOf(made, null);
    for (const [key, value] of entries) {
        Object.defineProperty(made, key, {
            configurable: true,
            enumerable: true,
            value,
            writable: true,
        });
    }
    return made;
}

export function copied<T>(held: Readonly<Record<string, T>>): Record<string, T> {
    return record(Object.entries(held));
}

// value: a record without one of its keys, as a run that takes a thing out of the state leaves it.

export function without<T>(held: Readonly<Record<string, T>>, key: string): Record<string, T> {
    return record(Object.entries(held).filter(([named]) => named !== key));
}
