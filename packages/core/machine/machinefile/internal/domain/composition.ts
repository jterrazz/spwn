import type { Given } from '../../contract/documents.ts';
import { libraryName } from '../../contract/machinefile.ts';

// value: one item of a list of a file: its name, whole, the file that lists it, and the manager that gives it when it
// is no name of the Library.
export type Listed = { readonly from: string; readonly name: string; readonly via?: string };

// invariant: a bare name a shared source writes is a file of that source, as the Library reads it.
function whole(name: string, from: string): string {
    return from.startsWith('@') && !name.startsWith('@') && libraryName(name)
        ? `${from.slice(0, from.indexOf('/') + 1)}${name}`
        : name;
}

function itemOf(one: unknown, from: string): Listed | undefined {
    if (typeof one === 'string') {
        return { from, name: whole(one, from) };
    }
    if (typeof one !== 'object' || one === null) {
        return undefined;
    }
    const said = new Map<string, unknown>(Object.entries(one));
    const name = said.get('name');
    if (typeof name === 'string') {
        return { from, name: whole(name, from) };
    }
    const [first] = said;
    return typeof first?.[1] === 'string' ? { from, name: first[1], via: first[0] } : undefined;
}

const pieces: ReadonlySet<string> = new Set(['packs', 'plugins']);

function wholeItem(one: unknown, from: string): unknown {
    if (typeof one === 'string') {
        return whole(one, from);
    }
    if (typeof one !== 'object' || one === null || !('name' in one)) {
        return one;
    }
    return typeof one.name === 'string' ? { ...one, name: whole(one.name, from) } : one;
}

// invariant: a pack or a plugin a shared source names by a bare word is read as that source's own wherever the file is
// planned, followed or shown, never as one of the owner's under the same word.
export function asRead(key: string, document: string, file: string): string {
    const read: unknown = pieces.has(key) ? JSON.parse(document) : undefined;
    if (!file.startsWith('@') || !Array.isArray(read)) {
        return document;
    }
    const items = JSON.stringify(read.map((one: unknown) => wholeItem(one, file)));
    return items === JSON.stringify(read) ? document : items;
}

// value: the items of a list a file gives; none when the key holds anything else than a list of names.
export function listedIn(given: Given | undefined): readonly Listed[] | undefined {
    if (given === undefined) {
        return undefined;
    }
    const read: unknown = JSON.parse(given.document);
    const items = Array.isArray(read) ? read.map((one: unknown) => itemOf(one, given.file)) : [];
    return Array.isArray(read) && items.every((one) => one !== undefined) ? items : undefined;
}

// value: a key that names one file of the Library, and the file that says it; none when it holds anything else.
export function wordOf(
    given: Given | undefined,
): undefined | { readonly from: string; readonly name: string } {
    const read: unknown = given === undefined ? undefined : JSON.parse(given.document);
    return given !== undefined && typeof read === 'string'
        ? { name: whole(read, given.file), from: given.file }
        : undefined;
}

function readOf({ document }: Given): unknown {
    return JSON.parse(document);
}

// value: the scopes the key `spwn` of a file names, and the file that says them; none when it holds anything else.
export function scopesOf(
    given: Given | undefined,
): undefined | { readonly from: string; readonly names: readonly string[] } {
    const read = given === undefined ? undefined : readOf(given);
    if (given === undefined || typeof read !== 'object' || read === null) {
        return undefined;
    }
    const entries = new Map<string, unknown>(Object.entries(read));
    const names = entries.get('scopes') ?? [];
    return [...entries.keys()].every((key) => key === 'scopes') &&
        Array.isArray(names) &&
        names.every((one) => typeof one === 'string')
        ? { from: given.file, names }
        : undefined;
}

// value: whether a file protects a machine, and the file that says it; none when it holds anything else.
export function guardOf(
    given: Given | undefined,
): undefined | { readonly from: string; readonly value: boolean } {
    const read = given === undefined ? undefined : readOf(given);
    return given !== undefined && typeof read === 'boolean'
        ? { from: given.file, value: read }
        : undefined;
}

// value: a number or a text a map of a file gives under a name.
export function scalarIn(given: Given | undefined, key: string): number | string | undefined {
    const read: unknown = given === undefined ? undefined : JSON.parse(given.document);
    if (typeof read !== 'object' || read === null) {
        return undefined;
    }
    const value = new Map<string, unknown>(Object.entries(read)).get(key);
    return typeof value === 'number' || typeof value === 'string' ? value : undefined;
}
