import { keys, marshalMap } from '../../../../kernel/call/json.ts';
import type { Given } from '../../contract/documents.ts';
import { badExtends } from '../../contract/modes.ts';

// value: what a chain resolves to, each key by its document and the file that gave it, and the names of the keys it
// resolves leaf by leaf.
export type Chain = ReadonlyMap<string, Given>;
export type Names = ReadonlySet<string>;

// value: the file each leaf of a key read by its leaves was given by; for one given whole, its file gave every leaf.
function filesOf(given: Given): ReadonlyMap<string, string> {
    if (given.leaves !== undefined) {
        return given.leaves;
    }
    return new Map((keys(given.document) ?? []).map((one) => [one.key, given.file] as const));
}

// invariant: a key read by its leaves (`leafed`) takes each leaf from the nearest file that writes it: the file's own
// leaves over those the chain below it resolved, each leaf on its own, so a file that writes one leaf keeps every
// other one the chain gave, and each leaf says the file that gave it, so `explain` names it. Any other key, one the
// chain below gives nothing, or a document of either side that is no map, is the file's own whole.
export function byLeaves(leafed: Names, below: Chain, key: string, own: Given): Given {
    const under = leafed.has(key) ? below.get(key) : undefined;
    const inherited = under === undefined ? undefined : keys(under.document);
    const written = keys(own.document);
    if (under === undefined || inherited === undefined || written === undefined) {
        return own;
    }
    const merged = new Map(inherited.map((one) => [one.key, one.raw] as const));
    const files = new Map(filesOf(under));
    for (const one of written) {
        merged.set(one.key, one.raw);
        files.set(one.key, own.file);
    }
    return { document: marshalMap(merged), file: own.file, leaves: files };
}

// value: whether a file extends another, through any number of files between them.
export type Extends = (file: string, other: string) => boolean;

// invariant: a key read by its leaves that two files give, neither extending the other, is merged by its leaves: each
// leaf given by one of them, or alike by both, is kept with the file that gave it; of a leaf the two give through
// different files, the one given by a file that extends the other's is kept, as the nearest file wins a leaf, so a
// leaf one parent inherits from a base the other parent rewrites is the rewrite. A leaf given differently by two files
// neither of which extends the other refuses the chain by both their names and the leaf. Undefined when a document of
// either is no map, which is then read whole.
export function mergedByLeaves(
    key: string,
    kept: readonly Given[],
    extending: Extends,
): Given | undefined {
    const merged = new Map<string, string>();
    const files = new Map<string, string>();
    for (const one of kept) {
        const written = keys(one.document);
        if (written === undefined) {
            return undefined;
        }
        const given = filesOf(one);
        for (const leaf of written) {
            const file = given.get(leaf.key) ?? one.file;
            const held = files.get(leaf.key);
            if (held === undefined || extending(file, held)) {
                merged.set(leaf.key, leaf.raw);
                files.set(leaf.key, file);
            } else if (
                held !== file &&
                !extending(held, file) &&
                merged.get(leaf.key) !== leaf.raw
            ) {
                throw badExtends.of(
                    `${held} and ${file} give ${key}.${leaf.key} differently, and neither extends the other`,
                );
            }
        }
    }
    const [first] = kept;
    return first === undefined
        ? undefined
        : { document: marshalMap(merged), file: first.file, leaves: files };
}

// invariant: a key two files give, neither extending the other, is given alike by both, or the chain is refused by
// both their names; given by no file, it is refused too.
export function alike(key: string, kept: readonly Given[]): Given {
    const [first, ...rest] = kept;
    if (first === undefined) {
        throw badExtends.of(`${key}: given by no file`);
    }
    const other = rest.find((one) => one.document !== first.document);
    if (other !== undefined) {
        throw badExtends.of(
            `${first.file} and ${other.file} give ${key} differently, and neither extends the other`,
        );
    }
    return first;
}
