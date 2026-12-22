import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { current, identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { nameHeld, noImage, noRoom, running } from '../../../contract/modes.ts';
import { nextGuestOf } from '../../domain/image.ts';
import { foundAt, freed, nextOf, nextRemoved } from './naming.ts';
import type { Naming } from './naming.ts';
import { written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { uncancelled } from './undo.ts';

// value: the bytes of a gigabyte, as the hypervisor counts a disk.
const gigabyte = 1_000_000_000;

// value: whether a record says a whole image of that name, whose guest is not known to be another's.
function whole(record: ImageRecord | undefined, name: string): record is ImageRecord {
    return record?.name === name && record.fetched !== '' && record.foreign !== true;
}

// invariant: only a whole image Spwn made, stopped and still the guest its record says, is ever replaced. A record kept
// before identities were says none, and its guest is taken for the one it made.
async function replaceable(context: Context, at: Naming, name: string): Promise<Guest | undefined> {
    const { guests, record } = await foundAt(context, at, name);
    const [guest, other] = guests;
    const alone = guest?.name === name && other === undefined;
    if (!alone || !whole(record, name) || (await at.holds?.(context, name)) === 'machine') {
        return undefined;
    }
    if (guest.running) {
        throw running.of(name);
    }
    const same =
        record.guest === undefined || (await identityOf(at.opened, context, name)) === record.guest;
    return same ? guest : undefined;
}

// invariant: the room both disks may take is said, and refused when it is missing, before anything is fetched. The old
// image is as it was whatever follows, so space that cannot be read is said and holds nothing back.
async function room(context: Context, at: Naming, name: string, disk: number): Promise<void> {
    const space = await at.opened.space?.(context);
    const free = space && Math.floor(space.free / gigabyte);
    if (free !== undefined && free < disk) {
        throw noRoom.of(
            `${name}: the new copy may take ${disk} GB beside the old one, and ${free} GB are free`,
        );
    }
    const left = free === undefined ? 'free space unread' : `${free} GB free`;
    progressOf(context).step(
        `check room for ${name}: up to ${disk} GB beside the old one, ${left}`,
    );
}

export async function replaces(
    context: Context,
    at: Naming,
    name: string,
    disk: number | undefined,
): Promise<boolean> {
    const old = await replaceable(context, at, name);
    if (old === undefined) {
        return false;
    }
    const copy = nextGuestOf(name);
    const { guests, recorded } = await foundAt(context, at, copy);
    if (guests.length > 0 || recorded) {
        throw nameHeld.of(`${name} is updated in ${copy}, and something else has that name`);
    }
    await room(context, at, name, disk ?? old.disk);
    return true;
}

// invariant: each step is read back from the guests, never from what was meant: with the copy still under its own name
// the old image goes and the copy takes its name, with the copy already there only the records are left to write. The
// identity of the copy is its own through the rename. Once begun it is not cancelled. It answers whether the image is
// the copy.
async function swapped(
    context: Context,
    at: Naming,
    name: string,
    next: ImageRecord,
): Promise<boolean> {
    const { book, opened } = at;
    const copy = nextGuestOf(name);
    const identity = next.guest ?? '';
    const ready = await current(opened, context, copy, identity);
    const going = uncancelled(context);
    if (ready?.running === true) {
        throw running.of(copy);
    }
    if (ready !== undefined) {
        const { guests } = await foundAt(context, at, name);
        if (guests.length > 0) {
            if ((await replaceable(context, at, name)) === undefined) {
                await freed(context, at, name);
            }
            progressOf(context).step(`replace ${name}`);
            const old = await identityOf(opened, context, name);
            await opened.delete(going, name, old === '' ? undefined : old);
        }
        await opened.rename(going, copy, name);
    } else if ((await current(opened, context, name, identity)) === undefined) {
        await book.delete(going, copy);
        return false;
    }
    await book.amend(going, name, () => written({ ...next, name }));
    await book.delete(going, copy);
    return true;
}

export async function swap(context: Context, at: Naming, name: string): Promise<void> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        throw noImage.of(`${name}: it was deleted while its new copy was made`);
    }
    if (!(await swapped(context, at, name, next))) {
        throw new Error(`The new copy of ${name} was removed before it took its name.`);
    }
}

// invariant: a copy whose record has no end was never whole. Its record was written while no guest had its name, so the
// guest there now is what that fetch or build left.
export async function settle(context: Context, at: Naming, name: string): Promise<boolean> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        return false;
    }
    if (next.fetched !== '') {
        return await swapped(context, at, name, next);
    }
    await nextRemoved(context, at, name);
    return false;
}
