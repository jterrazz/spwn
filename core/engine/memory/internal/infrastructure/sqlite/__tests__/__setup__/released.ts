import { background } from '../../../../../../../kernel/confirmation/context.ts';
import type { Place } from '../../../../../contract/memory.ts';
import type { Release, Step } from '../../../../domain/releases.ts';
import { open } from '../../sqlite.ts';
import { outside } from './held.ts';

// value: the stamps of three releases a proof brings a memory through: A, the earlier, B, and C, the later.
export const earlier = 21;
export const between = 22;
export const later = 23;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: B's step: every kept row's document gains `+b`.
export const toB: Step = (rows) => {
    for (const row of rows.list('probe.kept')) {
        rows.put(row.store, row.key, encoder.encode(`${decoder.decode(row.document)}+b`));
    }
};

// value: C's step: the kept rows move to a store of another name, each document gaining `+c`.
export const toC: Step = (rows) => {
    for (const row of rows.list('probe.kept')) {
        rows.delete(row.store, row.key);
        rows.put('probe.moved', row.key, encoder.encode(`${decoder.decode(row.document)}+c`));
    }
};

// value: the ledger of A, B and C, each step after A its own.
export function ledger(last: Step = toC): readonly Release[] {
    return [
        { release: 'a', stamp: earlier },
        { release: 'b', stamp: between, step: toB },
        { release: 'c', stamp: later, step: last },
    ];
}

// value: the rows A's memory holds.
export const kept = ['probe.kept/k1=one', 'probe.kept/k2=two'];

// value: a memory a build of a stamp made, holding A's rows, closed.
export async function made(place: Place, stamp: number): Promise<void> {
    const shelf = await open(place, stamp);
    for (const row of kept) {
        const [key = '', document = ''] = (row.split('/')[1] ?? '').split('=');
        await shelf.put(background(), 'probe.kept', key, encoder.encode(document));
    }
    await shelf.close();
}

// value: every row a database file holds, read from outside, as `store/key=document`.
export function rowsIn(path: string): readonly string[] {
    return outside(path, (database) =>
        database
            .query<{ document: Uint8Array; key: string; store: string }, []>(
                'SELECT store, key, document FROM row ORDER BY store, key',
            )
            .all()
            .map((row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`),
    );
}
