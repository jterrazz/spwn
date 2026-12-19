import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { current } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { written } from './record.ts';
import type { ImageRecord } from './record.ts';

type Candidate = { readonly name: string; readonly guest: string };
type Records = Book<ImageRecord>;

function changed(): Error {
    return new Error('Review the image guest manually before removing it.');
}

// invariant: revoke permission durably before any guest removal, even when the record must survive a failure.
export async function withdraw(
    context: Context,
    book: Records,
    name: string,
    expected?: Pick<ImageRecord, 'guest' | 'machinefile'>,
): Promise<void> {
    const [record] = await book.get(context, name);
    const held = expected ?? record;
    if (expected === undefined && held?.guest === undefined) {
        return;
    }
    await book.amend(context, name, (one) => {
        if (
            !one ||
            one.name !== name ||
            one.guest === undefined ||
            one.guest !== held?.guest ||
            one.fetched === '' ||
            one.machinefile !== held?.machinefile
        ) {
            throw changed();
        }
        return written({ ...one, guest: '' });
    });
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
        if (!record || record.machinefile !== undefined || !record.fetched) {
            continue;
        }
        if (record.name !== name) {
            throw changed();
        }
        const guest = record.guest ?? '';
        const match = guest ? await current(opened, context, name, guest) : undefined;
        if (!match) {
            if (guest) {
                await withdraw(context, book, name, { guest });
            }
            found.push({ name, guest: '' });
        } else if (!match.running) {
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
    await withdraw(context, book, name, { guest });
    const verified = await current(opened, context, name, guest);
    if (verified?.running !== false) {
        throw changed();
    }
    await opened.delete(context, name, guest);
    const [after] = await book.get(context, name);
    if (
        !after ||
        after.name !== name ||
        after.guest !== undefined ||
        after.machinefile !== undefined ||
        !after.fetched
    ) {
        throw changed();
    }
    await book.delete(context, name);
}
