import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { answered } from '../../../../../kernel/confirmation/known.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { nameHeld, noImage, noRoom, running } from '../../../contract/modes.ts';
import { nextGuestOf } from '../../domain/image.ts';
import { nextOf, nextRemoved, unproved } from './copy.ts';
import { foundAt, sight } from './found.ts';
import type { Naming } from './found.ts';
import { freed } from './naming.ts';
import { identified } from './reclaim.ts';
import { written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { uncancelled } from './undo.ts';
import { asks, blocked, judged } from './verdict.ts';
import type { Verdict } from './verdict.ts';

// value: the bytes of a gigabyte, as the hypervisor counts a disk.
const gigabyte = 1_000_000_000;

// value: whether a record says a whole image of that name. One that kept no identity, and whose guest was once found
// gone, says nothing of the guest there now.
function whole(record: ImageRecord | undefined, name: string): record is ImageRecord {
    const lost = record?.guest === undefined && record?.foreign === true;
    return record?.name === name && record.fetched !== '' && !lost;
}

// value: the image under a name that a new copy may replace, stopped: Spwn's by its identity, or one nothing can tell.
export type Old = Verdict & { readonly is: 'doubtful' | 'ours' };

export async function oldOf(context: Context, at: Naming, name: string): Promise<Old | undefined> {
    const { record, recorded } = await foundAt(context, at, name);
    if (!whole(record, name) || (await at.holds?.(context, name)) === 'machine') {
        return undefined;
    }
    const one = await judged(context, at.opened, name, { record, recorded });
    if (one.is === 'absent' || one.is === 'strange') {
        return undefined;
    }
    if (one.guest.running) {
        throw running.of(name);
    }
    return one;
}

// invariant: only a whole image Spwn made, stopped and still the guest its record says, is ever replaced. One nothing can
// tell waits for the name of the image to be typed.
async function replaceable(context: Context, at: Naming, name: string): Promise<Guest | undefined> {
    const one = await oldOf(context, at, name);
    if (one?.is === 'doubtful') {
        throw asks(name, one);
    }
    return one?.guest;
}

// invariant: the name typed for the doubt of that very guest is what lets one nothing can tell be replaced. It takes an
// identity then, kept with the record, so from here on it is compared as any other, by this update and by the next.
export async function adopted(context: Context, at: Naming, name: string): Promise<void> {
    const { record, recorded } = await foundAt(context, at, name);
    if (!whole(record, name) || (await at.holds?.(context, name)) === 'machine') {
        return;
    }
    const one = await judged(context, at.opened, name, { record, recorded });
    if (one.is !== 'doubtful' || one.guest.running || answered(context, name) !== one.seen) {
        return;
    }
    const identity = await identityOf(at.opened, context, name, true);
    if (identity !== '') {
        await identified(context, at.book, record, identity);
    }
}

// invariant: the room both disks may take is said, and refused when it is missing, before anything is fetched. The old
// image is as it was whatever follows, so space that cannot be read is said and holds nothing back.
export async function room(
    context: Context,
    at: Naming,
    name: string,
    disk: number,
): Promise<number | undefined> {
    const space = await at.opened.space?.(context);
    const free = space && Math.floor(space.free / gigabyte);
    if (free !== undefined && free < disk) {
        throw noRoom.of(
            `${name}: the new copy may take up to ${disk} GB beside the old one, and ${free} GB are free. A smaller one might have fitted, but its size is known only once it is made`,
        );
    }
    return free;
}

function roomSaid(context: Context, name: string, disk: number, free: number | undefined): void {
    const left = free === undefined ? 'free space unread' : `${free} GB free`;
    progressOf(context).step(
        `check room for ${name}: up to ${disk} GB beside the old one, ${left}`,
    );
}

// invariant: the name a copy is made under holds nothing, once what an earlier engine left there is settled.
export async function copyFree(context: Context, at: Naming, name: string): Promise<void> {
    const copy = nextGuestOf(name);
    const { guests, recorded } = await foundAt(context, at, copy);
    if (recorded) {
        throw nameHeld.of(
            `${name} is updated in ${copy}, and the record of another image has that name`,
        );
    }
    if (guests.length > 0) {
        throw await unproved(context, at, name);
    }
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
    await copyFree(context, at, name);
    const most = disk ?? old.disk;
    roomSaid(context, name, most, await room(context, at, name, most));
    return true;
}

// invariant: the old image is judged again here, since its key was lent while the copy was made. It goes by the identity
// its record keeps, so a guest that took its name at the last moment is refused by the hypervisor.
async function oldRemoved(context: Context, at: Naming, name: string): Promise<void> {
    const { guests, record } = await foundAt(context, at, name);
    if (guests.length === 0) {
        return;
    }
    if ((await replaceable(context, at, name)) === undefined) {
        await freed(context, at, name);
    }
    progressOf(context).step(`replace ${name}`);
    await at.opened.delete(uncancelled(context), name, record?.guest ?? '');
}

async function renamed(context: Context, at: Naming, name: string): Promise<void> {
    const copy = nextGuestOf(name);
    try {
        await at.opened.rename(uncancelled(context), copy, name);
    } catch (error) {
        throw new Error(
            `The old copy of ${name} is gone, and the new one, whole in ${copy}, could not take its name. Ask for ${name} again to finish it, with nothing deleted.`,
            { cause: error },
        );
    }
}

// value: where the whole copy of an image stands: still under its own name, under the image's already, or gone.
type Waiting = 'copy' | 'gone' | 'named';

// invariant: it is read from the guests, never from what was meant, by the identity of the copy, which is its own
// through the rename. A guest that is not proved to be the copy is refused, with nothing removed and its record kept.
export async function waiting(
    context: Context,
    at: Naming,
    name: string,
    next: ImageRecord,
): Promise<Waiting> {
    const { opened } = at;
    const copy = nextGuestOf(name);
    const kept = next.guest ?? '';
    const { guest, proof } = await sight(context, opened, copy, kept);
    if (proof === 'same') {
        if (guest?.running === true) {
            throw running.of(copy);
        }
        return 'copy';
    }
    const there = await sight(context, opened, name, kept);
    if (there.proof !== 'same' && proof !== 'absent') {
        throw await unproved(context, at, name);
    }
    if (there.proof === 'unproved' && there.guest !== undefined) {
        const record = { guest: kept };
        const one = await judged(context, opened, name, { record, recorded: true });
        throw blocked(
            `${name} was updated in ${copy}, which is gone, so the guest ${name} may be that copy`,
            name,
            one,
        );
    }
    return there.proof === 'same' ? 'named' : 'gone';
}

// invariant: with the copy still under its own name the old image goes and the copy takes its name, with the copy
// already there only the records are left to write. Once begun it is not cancelled. It answers whether the image is the
// copy.
async function swapped(
    context: Context,
    at: Naming,
    name: string,
    next: ImageRecord,
): Promise<boolean> {
    const { book } = at;
    const copy = nextGuestOf(name);
    const going = uncancelled(context);
    const where = await waiting(context, at, name, next);
    if (where === 'gone') {
        await book.delete(going, copy);
        return false;
    }
    if (where === 'copy') {
        await oldRemoved(context, at, name);
        await renamed(context, at, name);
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
        throw new Error(`The new copy of ${name} was gone before it took its name.`);
    }
}

// invariant: a copy whose record has no end was never whole, and no identity was kept to prove its guest. One still
// there is refused with its way out, never removed on its name alone.
export async function settle(context: Context, at: Naming, name: string): Promise<boolean> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        return false;
    }
    if (next.fetched !== '') {
        return await swapped(context, at, name, next);
    }
    if (!(await nextRemoved(context, at, name))) {
        throw await unproved(context, at, name);
    }
    return false;
}
