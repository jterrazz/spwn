import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { building, written } from './record.ts';
import type { Record } from './record.ts';

// value: whose a guest is by the records of the machines: one an image is built in, any other machine, or none of
// Spwn's. A record that cannot be read is a machine's, so nothing is removed on its account.
export async function holderOf(
    context: Context,
    book: Book<Record>,
    id: string,
): Promise<'build' | 'machine' | undefined> {
    try {
        const [kept, found] = await book.get(context, id);
        return found ? (kept && building(kept) ? 'build' : 'machine') : undefined;
    } catch {
        return 'machine';
    }
}

// value: a build no engine finished, by the record its guest was written down in: the guest, the base it was made from,
// and the identity the build read once the guest was made, empty when it was cut before.
export type Unfinished = {
    readonly base: string;
    // value: whether the clone of that guest was asked and no identity was kept of it yet.
    readonly cloning: boolean;
    readonly guest: string;
    readonly identity: string;
};

// value: every build whose record still stands. One that runs now has its record too: only who runs it can say so.
export async function unfinished(
    context: Context,
    book: Book<Record>,
): Promise<readonly Unfinished[]> {
    const [rows] = await book.list(context);
    return rows
        .filter(({ document: one, key }) => building(one) && one.id === key)
        .map(({ document: one }) => ({
            base: one.image,
            cloning: one.cloning === true,
            guest: one.id,
            identity: one.guest ?? '',
        }));
}

// invariant: the identity of a build guest is kept with its record as soon as it is made, so an engine that opens after
// a crash proves the guest by it, never by a name alone.
export async function proven(
    context: Context,
    book: Book<Record>,
    one: { readonly id: string; readonly identity: string },
): Promise<void> {
    await book.amend(context, one.id, (kept) => {
        if (kept === undefined || !building(kept)) {
            throw new Error(`The record of ${one.id} is gone.`);
        }
        return written({ ...kept, guest: one.identity });
    });
}

// value: what a brick that builds in a guest of its own asks of the records of the machines, over one book of them.
export function claimsOf(book: Book<Record>): {
    readonly holds: (context: Context, name: string) => ReturnType<typeof holderOf>;
    readonly prove: (context: Context, name: string, identity: string) => Promise<void>;
    readonly unfinished: (context: Context) => ReturnType<typeof unfinished>;
} {
    return {
        holds: async (context, name) => await holderOf(context, book, name),
        prove: async (context, id, identity) => {
            await proven(context, book, { id, identity });
        },
        unfinished: async (context) => await unfinished(context, book),
    };
}
