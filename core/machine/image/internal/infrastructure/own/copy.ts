import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { buildLeft, nameHeld, running } from '../../../contract/modes.ts';
import { fetched, nextGuestOf } from '../../domain/image.ts';
import { foundAt, removed, sight } from './found.ts';
import type { Claims, Naming } from './found.ts';
import type { ImageRecord } from './record.ts';
import { attempt } from './undo.ts';

// value: the record of the copy made beside an image, kept under the copy's own guest; none when that name is another's.
export async function nextOf(
    context: Context,
    book: Naming['book'],
    name: string,
): Promise<ImageRecord | undefined> {
    const [kept, found] = await book.get(context, nextGuestOf(name));
    return found && kept?.name === name ? kept : undefined;
}

// value: the refusal of a guest under the name of a copy that is not proved to be that copy.
export async function unproved(
    context: Context,
    at: Naming,
    name: string,
    known: boolean,
): Promise<Error> {
    const copy = nextGuestOf(name);
    if ((await at.holds?.(context, copy)) === 'machine') {
        return nameHeld.of(`${name} is updated in ${copy}, which is a machine`);
    }
    return buildLeft.of(
        known
            ? `${name} is updated in ${copy}, and the guest there now is not the copy Spwn made`
            : `${name} is updated in ${copy}, and Spwn could not prove that the guest there is its copy; ask again before deleting it`,
    );
}

// invariant: a copy goes with its image only when its identity proves it. A guest that is not proved is left whole, and
// its record with it, which is what names it to the owner. It answers whether the name of the copy is free now.
export async function nextRemoved(context: Context, at: Naming, name: string): Promise<boolean> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        return true;
    }
    const copy = nextGuestOf(name);
    const kept = next.guest ?? '';
    const machine = (await at.holds?.(context, copy)) === 'machine';
    const { proof } = machine ? { proof: 'absent' } : await sight(context, at.opened, copy, kept);
    if (proof === 'other' || proof === 'unproved') {
        return false;
    }
    if (proof === 'same') {
        await removed(context, at, copy, kept);
    }
    await at.book.delete(context, copy);
    return true;
}

// value: whether a name is the one an image this Mac knows is copied to, and no image's own.
export async function copies(context: Context, at: Claims, name: string): Promise<boolean> {
    let own = false;
    await attempt(
        (async () => {
            const [record] = await at.book.get(context, name);
            own = record?.name === name;
        })(),
    );
    if (own || (await at.holds?.(context, name)) === 'machine') {
        return false;
    }
    const [entries] = await at.book.list(context);
    const images = [...fetched, ...entries.map((entry) => entry.document)];
    return images.some((image) => nextGuestOf(image.name) === name);
}

// invariant: a copy asked by its own name goes alone, proved or not, since the owner typed that name; one that runs is
// refused, never stopped for it. It answers whether there was anything to delete.
export async function copyRemoved(context: Context, at: Naming, name: string): Promise<boolean> {
    if (!(await copies(context, at, name))) {
        return false;
    }
    const { guests, recorded } = await foundAt(context, at, name);
    const there = guests.filter((guest) => guest.name === name);
    if (there.some((guest) => guest.running)) {
        throw running.of(name);
    }
    for (const guest of there) {
        await removed(context, at, guest.name);
    }
    if (recorded) {
        await at.book.delete(context, name);
    }
    return recorded || there.length > 0;
}
