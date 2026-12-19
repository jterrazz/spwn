import { indented, parse, quoted } from './json.ts';
import type { Node } from './json.ts';

// value: one value a merge wrote into the owner's file, by its path of keys: a value it added, as its JSON, or a
// container it made to hold one.
export type Entry =
    | { readonly made: true; readonly path: readonly string[] }
    | { readonly path: readonly string[]; readonly value: string };

// value: a value of the fragment a merge did not write, since the file already held another there: whose it is, the
// owner's or a setting's that wrote it, by its name.
export type Kept = { readonly path: string; readonly whose: string };

// value: the owner, as a kept value says whose it is.
export const owner = "the owner's";

type Held = { readonly fields: Map<string, Node>; readonly keys: string[] };

function isHeld(node: Node | undefined): node is Held {
    return node !== undefined && 'fields' in node;
}

function encode(node: Node, indent: string): string {
    if (!isHeld(node)) {
        return indented(node.raw, indent);
    }
    if (node.keys.length === 0) {
        return indent === '' ? '{}\n' : '{}';
    }
    const inner = node.keys.map(
        (key) =>
            `${indent}  ${quoted(key)}: ${encode(node.fields.get(key) ?? { raw: 'null' }, `${indent}  `)}`,
    );
    return `{\n${inner.join(',\n')}\n${indent}}${indent === '' ? '\n' : ''}`;
}

function same(one: Node, other: Node): boolean {
    return encode(one, '') === encode(other, '');
}

// value: the file read as one object; an empty file is an empty object, and a file that holds no object is refused for
// what it is.
function object(raw: string): Held {
    if (raw.trim() === '') {
        return { fields: new Map(), keys: [] };
    }
    let read: Node;
    try {
        read = parse(raw);
    } catch (error) {
        throw new Error(`is no JSON: ${error instanceof Error ? error.message : String(error)}`, {
            cause: error,
        });
    }
    if (!isHeld(read)) {
        throw new Error('holds no object');
    }
    return read;
}

function entries(value: Node, path: readonly string[]): readonly Entry[] {
    if (!isHeld(value)) {
        return [{ path, value: value.raw }];
    }
    return [
        { made: true, path },
        ...value.keys.flatMap((key) =>
            entries(value.fields.get(key) ?? { raw: 'null' }, [...path, key]),
        ),
    ];
}

function whose(others: ReadonlyMap<string, readonly Entry[]>, path: readonly string[]): string {
    for (const name of [...others.keys()].toSorted()) {
        const wrote = (others.get(name) ?? []).some(
            (entry) => !('made' in entry) && entry.path.join('\u0000') === path.join('\u0000'),
        );
        if (wrote) {
            return `${name}'s`;
        }
    }
    return owner;
}

// invariant: a merge adds to the owner's file what the fragment holds and the file does not, and nothing else: every
// value the file holds stays, said kept, as another setting's when its record holds it and as the owner's otherwise,
// whatever shape the fragment gives it. Every key keeps its place, and the file is written once, two spaces deep. What
// it wrote is answered, so the taking back removes that and no more.
export function merge(
    file: string,
    fragment: string,
    others: ReadonlyMap<string, readonly Entry[]>,
): readonly [string, readonly Entry[], readonly Kept[]] {
    const held = object(file);
    let given: Held;
    try {
        given = object(fragment);
    } catch (error) {
        throw new Error(`the fragment ${error instanceof Error ? error.message : String(error)}`, {
            cause: error,
        });
    }
    const wrote: Entry[] = [];
    const kept: Kept[] = [];
    const into = (mine: Held, from: Held, path: readonly string[]): void => {
        for (const key of from.keys) {
            const at = [...path, key];
            const value = from.fields.get(key) ?? { raw: 'null' };
            const there = mine.fields.get(key);
            if (there === undefined) {
                mine.keys.push(key);
                mine.fields.set(key, value);
                wrote.push(...entries(value, at));
            } else if (isHeld(there) && isHeld(value)) {
                into(there, value, at);
            } else if (!same(there, value)) {
                kept.push({ path: at.join('.'), whose: whose(others, at) });
            }
        }
    };
    into(held, given, []);
    return [encode(held, ''), wrote, kept];
}

function parentOf(held: Held, path: readonly string[]): Held | undefined {
    let parent: Held = held;
    for (const key of path.slice(0, -1)) {
        const next = parent.fields.get(key);
        if (!isHeld(next)) {
            return undefined;
        }
        parent = next;
    }
    return parent;
}

function drop(parent: Held, key: string): void {
    parent.fields.delete(key);
    parent.keys.splice(parent.keys.indexOf(key), 1);
}

// invariant: the taking back removes each value the merge wrote that the file still holds as it was written, then each
// container it made that holds nothing any more; a value edited since is left and said by its path, and a container
// the owner put a value in is his and stays.
export function unmerge(
    file: string,
    wrote: readonly Entry[],
): readonly [string, readonly string[]] {
    const held = object(file);
    const edited: string[] = [];
    for (const made of [false, true]) {
        for (const entry of wrote.toReversed()) {
            const parent = 'made' in entry === made ? parentOf(held, entry.path) : undefined;
            const key = entry.path.at(-1) ?? '';
            const value = parent?.fields.get(key);
            if (parent === undefined || value === undefined) {
                continue;
            }
            if ('made' in entry) {
                if (isHeld(value) && value.keys.length === 0) {
                    drop(parent, key);
                }
            } else if (same(value, { raw: entry.value })) {
                drop(parent, key);
            } else {
                edited.push(entry.path.join('.'));
            }
        }
    }
    return [encode(held, ''), edited];
}
