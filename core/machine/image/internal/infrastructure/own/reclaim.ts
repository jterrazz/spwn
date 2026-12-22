import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { current } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { sight } from './found.ts';
import { written } from './record.ts';
import type { ImageRecord } from './record.ts';

type Candidate = { readonly name: string; readonly guest: string };
type Records = Book<ImageRecord>;

// value: whether a record is one of an image fetched, whole, which alone is ever removed on its own.
function pinnedWhole(record: ImageRecord | undefined): record is ImageRecord {
    return record !== undefined && record.machinefile === undefined && record.fetched !== '';
}

function changed(): Error {
    return new Error('Review the image guest manually before removing it.');
}

type Kept = Pick<ImageRecord, 'fetched' | 'guest'>;

// value: whether a record is still the one that was read, so a fetch or a build since is never marked for it.
function still(one: ImageRecord | undefined, name: string, kept: Kept): one is ImageRecord {
    return (
        one?.name === name &&
        one.fetched !== '' &&
        one.fetched === kept.fetched &&
        one.guest === kept.guest
    );
}

// invariant: the mark that the guest under a name may not be the one Spwn made is written or taken back, and the
// identity kept is never forgotten: without it, any guest under that name later would be taken for the image.
export async function judge(
    context: Context,
    book: Records,
    name: string,
    said: { readonly foreign: boolean; readonly kept: Kept },
): Promise<void> {
    await book.amend(context, name, (one) => {
        if (!still(one, name, said.kept)) {
            throw changed();
        }
        return written({ ...one, foreign: said.foreign });
    });
}

// value: the identity a guest was given once its image was named, kept with the record read before it.
export async function identified(
    context: Context,
    book: Records,
    kept: ImageRecord,
    guest: string,
): Promise<void> {
    await book.amend(context, kept.name, (one) => {
        if (!still(one, kept.name, kept)) {
            throw changed();
        }
        return written({ ...one, guest });
    });
}

// invariant: revoke permission durably before any guest removal, even when the record must survive a failure.
export async function withdraw(
    context: Context,
    book: Records,
    name: string,
    kept: Kept,
): Promise<void> {
    await judge(context, book, name, { foreign: true, kept });
}

export async function candidates(
    context: Context,
    book: Records,
    opened: Hypervisor,
    pinned: readonly string[],
) {
    const found: Candidate[] = [];
    for (const name of pinned) {
        const [record] = await book.get(context, name);
        if (!pinnedWhole(record)) {
            continue;
        }
        if (record.name !== name) {
            throw changed();
        }
        const guest = record.guest ?? '';
        const { guest: there, proof } = await sight(context, opened, name, guest);
        if (proof === 'absent' || proof === 'other') {
            await withdraw(context, book, name, record);
        }
        if (proof !== 'same' || record.foreign === true) {
            found.push({ name, guest: '' });
        } else if (there?.running === false) {
            found.push({ name, guest });
        }
    }
    return found;
}

export async function reclaim(
    context: Context,
    book: Records,
    opened: Hypervisor,
    { name, guest }: Candidate,
) {
    if (!guest || context.signal.aborted) {
        throw changed();
    }
    const [before] = await book.get(context, name);
    if (before === undefined || before.foreign === true) {
        throw changed();
    }
    await withdraw(context, book, name, { fetched: before.fetched, guest });
    const verified = await current(opened, context, name, guest);
    if (verified?.running !== false) {
        throw changed();
    }
    await opened.delete(context, name, guest);
    const [after] = await book.get(context, name);
    const kept = { fetched: before.fetched, guest };
    if (!pinnedWhole(after) || !still(after, name, kept) || after.foreign !== true) {
        throw changed();
    }
    await book.delete(context, name);
}
