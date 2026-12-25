import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { nameHeld, running } from '../../../contract/modes.ts';
import { fetched, nextGuestOf } from '../../domain/image.ts';
import { foundAt, removed } from './found.ts';
import type { Claims, Naming, Sight } from './found.ts';
import type { ImageRecord } from './record.ts';
import { attempt } from './undo.ts';
import { allowed, blocked, judged } from './verdict.ts';

// value: the record of the copy made beside an image, kept under the copy's own guest; none when that name is another's.
export async function nextOf(
    context: Context,
    book: Naming['book'],
    name: string,
): Promise<ImageRecord | undefined> {
    const [kept, found] = await book.get(context, nextGuestOf(name));
    return found && kept?.name === name ? kept : undefined;
}

// value: the refusal of a guest under the name of a copy that is not proved to be that copy, by the record kept of the
// copy, or by none once that record is to go.
export async function unproved(
    context: Context,
    at: Naming,
    name: string,
    kept = true,
): Promise<Error> {
    const copy = nextGuestOf(name);
    if ((await at.holds?.(context, copy)) === 'machine') {
        return nameHeld.of(`${name} is updated in ${copy}, which is a machine`);
    }
    const { record, recorded } = kept
        ? await foundAt(context, at, copy)
        : { record: undefined, recorded: false };
    const one = await judged(context, at.opened, copy, { record, recorded });
    return blocked(`${name} is updated in ${copy}`, copy, one);
}

// value: what stands under the name of a copy, by its record; a machine of that name is no copy.
export async function copySight(
    context: Context,
    at: Naming,
    name: string,
    next: ImageRecord,
): Promise<Sight['proof']> {
    const copy = nextGuestOf(name);
    if ((await at.holds?.(context, copy)) === 'machine') {
        return 'absent';
    }
    const one = await judged(context, at.opened, copy, { record: next, recorded: true });
    if (one.is === 'strange') {
        return one.other ? 'other' : 'unproved';
    }
    const sights = { absent: 'absent', doubtful: 'unproved', ours: 'same' } as const;
    return sights[one.is];
}

// invariant: a copy goes with its image only when its identity, or the record of its clone, proves it. A guest that is not proved is left whole, and
// its record with it, which is what names it to the owner. It answers whether the name of the copy is free now.
export async function nextRemoved(context: Context, at: Naming, name: string): Promise<boolean> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        return true;
    }
    const copy = nextGuestOf(name);
    const proof = await copySight(context, at, name, next);
    if (proof === 'other' || proof === 'unproved') {
        return false;
    }
    if (proof === 'same') {
        await removed(context, at, copy, next.guest ?? '');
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

// invariant: a copy asked by its own name goes alone, judged as any guest is; one that runs is refused, never stopped
// for it. It answers whether there was anything to delete.
export async function copyRemoved(context: Context, at: Naming, name: string): Promise<boolean> {
    if (!(await copies(context, at, name))) {
        return false;
    }
    const { record, recorded } = await foundAt(context, at, name);
    const one = await judged(context, at.opened, name, { record, recorded });
    allowed(context, name, one);
    if (one.is === 'ours' || one.is === 'doubtful') {
        if (one.guest.running) {
            throw running.of(name);
        }
        await removed(context, at, name, one.identity);
    }
    if (recorded) {
        await at.book.delete(context, name);
    }
    return recorded;
}
