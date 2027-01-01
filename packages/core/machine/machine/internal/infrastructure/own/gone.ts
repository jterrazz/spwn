import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { moved } from '../../../contract/guests.ts';
import type { Gone } from '../../application/gateway/host.ts';
import { folded, guestNamed } from '../../domain/name.ts';
import { notMade } from './listing.ts';
import { creationsOf } from './made.ts';
import { building, unread } from './record.ts';
import type { Record } from './record.ts';

type Kept = {
    readonly book: Book<Record>;
    readonly open: (context: Context) => Promise<Hypervisor>;
};

// value: a finished machine, kept or a throwaway, by its name or its id whose guest is gone: the list of the hypervisor
// answered, no guest has its id, and no folder holds the mark kept of it. A record of which no mark was kept is told by
// the list and its folder alone, so its guest is not known to be gone.
// invariant: only a person's delete asks it of a kept machine: a night judges throwaways alone. Nothing is changed, and
// what cannot be read is a failure, never a guest that is gone.
export async function goneOf(
    host: Kept,
    context: Context,
    name: string,
): Promise<Gone | undefined> {
    const [rows] = await host.book.list(context);
    const one = guestNamed(
        rows.map((row) => row.document),
        name,
    );
    if (one === undefined || building(one) || one.system === unread) {
        return undefined;
    }
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    if (guests.some((guest) => folded(guest.name) === folded(one.id))) {
        return undefined;
    }
    const now = await opened.bearer?.(context, one.id, one.guest ?? '');
    if (now === undefined) {
        return undefined;
    }
    if (now !== '') {
        throw moved.of(`${one.name}: its guest is ${now} now`);
    }
    return { known: (one.guest ?? '') !== '', machine: notMade(one, creationsOf(rows)) };
}
