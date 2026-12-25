import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { pinned } from '../../../../hypervisor/contract/pinned.ts';
import { imagePath } from '../../../../machinefile/contract/machinefile.ts';
import { running, unpinned } from '../../../contract/modes.ts';
import type { Asked, Foretold } from '../../application/gateway/store.ts';
import { buildGuestOf, nextGuestOf } from '../../domain/image.ts';
import type { Held, Recipe } from '../../domain/image.ts';
import { copySight, nextOf, unproved } from './copy.ts';
import { foundAt } from './found.ts';
import type { Naming } from './found.ts';
import { benchLeft, freeable, marked } from './naming.ts';
import { heldOf } from './record.ts';
import { copyFree, oldOf, room, waiting } from './replacing.ts';
import type { Old } from './replacing.ts';

// value: what settling an image an earlier engine left halfway does: whether a person is asked first, the copy it
// takes away, the image it finishes, with the gigabytes of its disk, and whether the copy leaves its name.
type Settling = {
    readonly asks: boolean;
    readonly clears?: string;
    readonly frees?: boolean;
    readonly finishes?: { readonly disk: number; readonly held: Held };
};

// value: the image a finished copy takes the place of, as it is judged when the copy takes its name; none once gone.
async function leaving(context: Context, at: Naming, name: string): Promise<Old | undefined> {
    const { guests } = await foundAt(context, at, name);
    if (guests.length === 0) {
        return undefined;
    }
    const one = await oldOf(context, at, name);
    if (one === undefined) {
        await freeable(context, at, name);
    }
    return one;
}

// invariant: it reads and refuses all `settle` does, in its order, and changes nothing. One a person must be asked about
// is said, not refused.
async function settling(context: Context, at: Naming, name: string): Promise<Settling> {
    const next = await nextOf(context, at.book, name);
    if (next === undefined) {
        return { asks: false };
    }
    const copy = nextGuestOf(name);
    if (next.fetched === '') {
        const proof = await copySight(context, at, name, next);
        if (proof === 'other' || proof === 'unproved') {
            throw await unproved(context, at, name);
        }
        return { asks: false, ...(proof === 'same' && { clears: copy, frees: true }) };
    }
    const where = await waiting(context, at, name, next);
    if (where === 'gone') {
        return { asks: false };
    }
    const old = where === 'copy' ? await leaving(context, at, name) : undefined;
    const { guests } = await foundAt(context, at, where === 'copy' ? copy : name);
    const disk = guests[0]?.disk ?? 0;
    return {
        asks: old?.is === 'doubtful',
        finishes: { disk, held: heldOf(next) },
        frees: where === 'copy',
    };
}

// invariant: a guest is there under its exact name alone, as `held` reads it; the mark `held` may write is not written.
export async function standing(
    context: Context,
    at: Naming,
    name: string,
): Promise<Held | undefined> {
    const [kept, found] = await at.book.get(context, name);
    const guests = await at.opened.guests(context);
    const there = guests.some((one) => one.name === name);
    return found && there && kept?.name === name && kept.fetched !== '' ? heldOf(kept) : undefined;
}

// invariant: the name of the copy is judged as it is once `settle` ended: its record gone, and its guest too when it took
// the name of the image or was taken away. A guest that has the name then refuses the copy, as the make refuses it.
async function copyJudged(
    context: Context,
    at: Naming,
    name: string,
    frees: boolean,
): Promise<void> {
    if ((await nextOf(context, at.book, name)) === undefined) {
        await copyFree(context, at, name);
        return;
    }
    const { guests } = await foundAt(context, at, nextGuestOf(name));
    if (!frees && guests.length > 0) {
        throw await unproved(context, at, name, false);
    }
}

// value: the copy a make puts beside the image held; none when nothing is held there that a copy may replace.
async function beside(
    context: Context,
    at: Naming,
    { disk, name }: Asked,
    { finishes: finished, frees = false }: Settling,
): Promise<Pick<Foretold, 'asks' | 'room'> | undefined> {
    if (finished !== undefined) {
        const { guests } = await foundAt(context, at, name);
        if (guests.some((one) => one.running)) {
            throw running.of(name);
        }
        await copyJudged(context, at, name, frees);
        const most = disk ?? finished.disk;
        return { asks: false, room: { disk: most, free: await room(context, at, name, most) } };
    }
    const old = await oldOf(context, at, name);
    if (old === undefined) {
        return undefined;
    }
    await copyJudged(context, at, name, frees);
    const most = disk ?? old.guest.disk;
    const free = await room(context, at, name, most);
    return { asks: old.is === 'doubtful', room: { disk: most, free } };
}

// invariant: a build guest is refused as the build refuses it, and its base last, as the hypervisor would.
async function benched(
    context: Context,
    at: Naming,
    { base, machinefile, name }: Recipe,
): Promise<string | undefined> {
    const left = await benchLeft(context, at, name);
    const bench = buildGuestOf(name);
    if (at.markable !== undefined) {
        await marked(at.markable(context, bench, left !== undefined), name);
    }
    if (!pinned(base)) {
        throw unpinned.of(`${imagePath(machinefile)}: ${base}`);
    }
    return left?.guest;
}

// value: the make itself, once what an earlier engine left is settled.
async function making(
    context: Context,
    at: Naming,
    asked: Asked,
    settled: Settling,
): Promise<Pick<Foretold, 'asks' | 'clears' | 'makes' | 'room'>> {
    const { name, recipe } = asked;
    const replaced = await beside(context, at, asked, settled);
    const own = replaced === undefined ? await freeable(context, at, name) : undefined;
    const bench = recipe && (await benched(context, at, recipe));
    const clears = [own?.guest === undefined ? '' : name, bench ?? ''].filter(Boolean);
    return replaced === undefined
        ? { asks: false, clears, makes: 'first' }
        : { ...replaced, clears, makes: 'beside' };
}

// invariant: it judges a make in the order the make does, refuses what it refuses, and changes nothing.
export async function foretold(context: Context, at: Naming, asked: Asked): Promise<Foretold> {
    const { again, name, onlyHeld, same } = asked;
    const settled = await settling(context, at, name);
    const { finishes } = settled;
    const kept = finishes?.held ?? (await standing(context, at, name));
    const finished = finishes !== undefined;
    const clears = settled.clears === undefined ? [] : [settled.clears];
    const held = kept !== undefined;
    const current = held && same(kept) && (finished || !again);
    if (current || (!held && onlyHeld)) {
        return { asks: settled.asks, clears, finishes: finished, held, makes: 'none' };
    }
    const made = await making(context, at, asked, settled);
    return {
        ...made,
        asks: settled.asks || made.asks,
        clears: [...clears, ...made.clears],
        finishes: finished,
        held,
    };
}
