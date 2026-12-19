import { background } from '../../../confirmation/context.ts';
import { held } from '../../../failure/failure.ts';
import type { Shelf } from '../../record.ts';

// value: what a case saw of a shelf, and what the contract wants it to see.
export type Seen = { readonly got: unknown; readonly want: unknown };

export const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytes(written: string): Uint8Array {
    return encoder.encode(written);
}

export function said(read: Uint8Array): string {
    return decoder.decode(read);
}

export async function put(
    shelf: Shelf,
    store: string,
    key: string,
    document: string,
): Promise<void> {
    await shelf.put(context, store, key, bytes(document));
}

// value: the rows a store lists, each `key=document`, a row of another store marked with its store.
export async function listed(shelf: Shelf, store: string): Promise<string[]> {
    const rows = await shelf.list(context, store);
    return rows.map(
        (row) => `${row.store === store ? '' : `${row.store}!`}${row.key}=${said(row.document)}`,
    );
}

export async function every(shelf: Shelf, stores: readonly string[]): Promise<string[][]> {
    return await Promise.all(stores.map(async (store) => await listed(shelf, store)));
}

// value: what an act threw, or nothing.
export async function thrown(act: () => Promise<unknown>): Promise<unknown> {
    try {
        await act();
    } catch (error) {
        return error;
    }
    return undefined;
}

export function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}
