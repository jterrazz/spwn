import type { Worth } from '@spwn/core/kernel/schema/written';

import { named, resolved } from './name.ts';
import type { Name } from './name.ts';

// value: one item of a list of a file: the key that names it and the name as written, what a pinned one says more, and
// the file of the Library it is, none for a package named by its manager.
export type Item = {
    readonly beside?: Readonly<Record<string, Worth>>;
    readonly by: string;
    readonly item: string;
    readonly name?: Name;
};

function isWorth(value: unknown): value is Worth {
    return typeof value === 'string' || typeof value === 'number';
}

function nameOf(written: string, from: string): { readonly name?: Name } {
    try {
        return { name: resolved(named(written), from) };
    } catch {
        return {};
    }
}

function itemOf(one: unknown, from: string): Item | undefined {
    if (typeof one === 'string') {
        return { by: 'name', item: one, ...nameOf(one, from) };
    }
    if (typeof one !== 'object' || one === null) {
        return undefined;
    }
    const said = new Map<string, unknown>(Object.entries(one));
    const by = said.has('name') ? 'name' : ([...said.keys()][0] ?? '');
    const item = said.get(by);
    said.delete(by);
    const beside = [...said].filter((pair): pair is [string, Worth] => isWorth(pair[1]));
    if (typeof item !== 'string' || beside.length !== said.size) {
        return undefined;
    }
    return {
        beside: Object.fromEntries(beside),
        by,
        item,
        ...(by === 'name' ? nameOf(item, from) : {}),
    };
}

// value: the items of a list, given as JSON, a bare name read in the source of the file that holds it; undefined when one
// is no name nor a flat map, which only a hand can copy.
export function itemsOf(document: string, from: string): readonly Item[] | undefined {
    const read: unknown = JSON.parse(document);
    const items = (Array.isArray(read) ? read : []).map((one: unknown) => itemOf(one, from));
    return items.every((one) => one !== undefined) ? items : undefined;
}

// value: the scalars of a map given as JSON, in its order.
export function scalarsOf(document: string): readonly (readonly [string, Worth])[] {
    const read: unknown = JSON.parse(document);
    return typeof read === 'object' && read !== null
        ? Object.entries(read).filter((pair): pair is [string, Worth] => isWorth(pair[1]))
        : [];
}
