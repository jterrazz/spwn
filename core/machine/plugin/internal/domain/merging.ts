// value: one entry a merge adds to the owner's JSON file, by its path of keys from the top: a key his object lacked,
// with the whole value it takes (`value`), or one entry appended to an array of his (`item`).
export type Added =
    | { readonly path: readonly string[]; readonly item: unknown }
    | { readonly path: readonly string[]; readonly value: unknown };

type Json = Readonly<Record<string, unknown>>;

function isObject(value: unknown): value is Json {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: a JSON value written with its keys sorted at every depth, so two values that hold the same are one text.
export function canonical(value: unknown): string {
    if (Array.isArray(value)) {
        return `[${value.map(canonical).join(',')}]`;
    }
    if (isObject(value)) {
        return `{${Object.keys(value)
            .toSorted()
            .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
            .join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
}

export function same(one: unknown, other: unknown): boolean {
    return canonical(one) === canonical(other);
}

// value: an added entry as one text, so two lists of them are compared and searched by it.
export function addedText(added: Added): string {
    return 'item' in added
        ? `item ${JSON.stringify(added.path)} ${canonical(added.item)}`
        : `value ${JSON.stringify(added.path)} ${canonical(added.value)}`;
}

// value: a JSON text read as one object, none for a text that holds no object; an empty text is an empty object.
export function objectOf(text: string): Json | undefined {
    if (text.trim() === '') {
        return {};
    }
    try {
        const value: unknown = JSON.parse(text);
        return isObject(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

function at(value: unknown, path: readonly string[]): unknown {
    let held: unknown = value;
    for (const key of path) {
        if (!isObject(held) || !Object.hasOwn(held, key)) {
            return undefined;
        }
        held = held[key];
    }
    return held;
}

// invariant: a merge adds what the plugin's object holds and the owner's does not, and nothing else (the orchestrator's
// ruling of L4b, 2026-12-15): two objects merge by key, a key of his kept with its value whatever ours holds there, and
// a key he lacks taken whole from ours; two arrays are their union, his entries first in his order, then each entry of
// ours he does not hold, once, in our order; any other pair keeps his value. No value of his is changed or moved.
export function additions(his: Json, ours: Json): readonly Added[] {
    const added: Added[] = [];
    const walk = (mine: Json, theirs: Json, path: readonly string[]): void => {
        for (const key of Object.keys(theirs)) {
            const here = [...path, key];
            const value = theirs[key];
            if (!Object.hasOwn(mine, key)) {
                added.push({ path: here, value });
                continue;
            }
            const held = mine[key];
            if (isObject(held) && isObject(value)) {
                walk(held, value, here);
            } else if (Array.isArray(held) && Array.isArray(value)) {
                const seen = new Set(held.map(canonical));
                for (const item of value) {
                    if (!seen.has(canonical(item))) {
                        seen.add(canonical(item));
                        added.push({ item, path: here });
                    }
                }
            }
        }
    };
    walk(his, ours, []);
    return added;
}

// value: whether the file holds an added entry as Spwn added it: the key with that very value, or that entry in the
// array at its path.
export function holds(file: Json, added: Added): boolean {
    const held = at(file, added.path);
    if ('item' in added) {
        return Array.isArray(held) && held.some((one) => same(one, added.item));
    }
    return held !== undefined && same(held, added.value);
}

function cloned(value: unknown): unknown {
    return JSON.parse(JSON.stringify(value) ?? 'null');
}

// value: the file with each entry given taken out, as far as it still holds it as Spwn added it: a key with that very
// value is removed, and the first entry of that array that equals the one Spwn appended. Every other byte of meaning
// stays: a key or an entry he edited since is his, and kept.
export function without(file: Json, gone: readonly Added[]): Json {
    const copy = cloned(file);
    if (!isObject(copy)) {
        return {};
    }
    for (const added of gone.toReversed()) {
        const parent = at(copy, added.path.slice(0, -1));
        const key = added.path.at(-1) ?? '';
        if (!isObject(parent) || !Object.hasOwn(parent, key)) {
            continue;
        }
        const held = parent[key];
        if ('item' in added) {
            if (Array.isArray(held)) {
                const index = held.findIndex((one) => same(one, added.item));
                if (index !== -1) {
                    held.splice(index, 1);
                }
            }
        } else if (same(held, added.value)) {
            Reflect.deleteProperty(parent, key);
        }
    }
    return copy;
}

// value: the file a merge leaves, as its step writes it: the entries given taken out (`without`), then each added at
// its path, a key set whole and an entry at the end of its array, the objects on the way made where they lack.
export function merged(file: Json, gone: readonly Added[], added: readonly Added[]): Json {
    const copy: Record<string, unknown> = { ...without(file, gone) };
    for (const one of added) {
        let parent = copy;
        for (const key of one.path.slice(0, -1)) {
            const next = parent[key];
            const object: Record<string, unknown> = isObject(next) ? { ...next } : {};
            parent[key] = object;
            parent = object;
        }
        const key = one.path.at(-1) ?? '';
        if ('item' in one) {
            const held = parent[key];
            const list: readonly unknown[] = Array.isArray(held) ? held : [];
            parent[key] = [...list, cloned(one.item)];
        } else {
            parent[key] = cloned(one.value);
        }
    }
    return copy;
}
