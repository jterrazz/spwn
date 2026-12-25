import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held, refused as refusal } from '../../../../../kernel/failure/failure.ts';
import { nameHeld, occupied, running } from '../../../contract/modes.ts';
import { buildGuestOf } from '../../domain/image.ts';
import { besideName, byHand, deleteOf } from '../../domain/way.ts';
import { copies, copyRemoved, nextOf, nextRemoved } from './copy.ts';
import { fixed, folded, foundAt, removed } from './found.ts';
import type { Claims, Naming } from './found.ts';
import { leftOf, taken } from './interrupted.ts';
import type { Leaving, Left } from './interrupted.ts';
import { withdraw } from './reclaim.ts';
import { attempt } from './undo.ts';
import { allowed, blocked, judged, known, seenOf } from './verdict.ts';
import type { Kept, Verdict } from './verdict.ts';

function leavingOf(at: Naming): Leaving {
    const { opened, underway, unfinished, unmark } = at;
    return {
        open: async () => await Promise.resolve(opened),
        ...(underway && { underway }),
        ...(unfinished && { unfinished }),
        ...(unmark && { unmark }),
    };
}

// value: whose the guest an interrupted build left is, by the identity kept with the record of that build.
async function benchJudged(context: Context, at: Naming, bench: string): Promise<Verdict> {
    const rows = (await at.unfinished?.(context)) ?? [];
    const { cloning = false, identity: guest = '' } = rows.find((row) => row.guest === bench) ?? {};
    return await judged(context, at.opened, bench, { record: { cloning, guest }, recorded: true });
}

// value: what a make that was cut left under a name: its record, and its guest, by the identity it bears, if one is there.
type Leftover = { readonly guest?: string };

// invariant: a record alone never holds a name: once the hypervisor lists no guest under it, nothing is left to
// protect. A list that cannot be read clears nothing. A guest a cut make left there, proved to be Spwn's, goes with its
// record. Any other is left whole, and the refusal says what frees the name: the person's own tool for a guest that is
// not Spwn's, a delete for any other. It answers what is left to clear, and changes nothing.
export async function freeable(
    context: Context,
    at: Naming,
    name: string,
): Promise<Leftover | undefined> {
    const { guests, record, recorded } = await foundAt(context, at, name);
    if (guests.some((guest) => guest.running)) {
        throw running.of(name);
    }
    if (guests.length === 0) {
        return recorded ? {} : undefined;
    }
    if ((await at.holds?.(context, name)) === 'machine') {
        throw nameHeld.of(`${name} is a machine`);
    }
    if (!recorded && !fixed(name)) {
        throw nameHeld.of(`${name} is a guest Spwn did not make`, byHand(name));
    }
    const one = await judged(context, at.opened, name, { record, recorded });
    known(name, one);
    if (one.is === 'ours' && record?.name === name && record.fetched === '') {
        return { guest: one.identity };
    }
    throw occupied.of(name, `\`${deleteOf(name)}\``);
}

export async function freed(context: Context, at: Naming, name: string): Promise<void> {
    const left = await freeable(context, at, name);
    if (left?.guest !== undefined) {
        await removed(context, at, name, left.guest);
    }
    if (left !== undefined) {
        await at.book.delete(context, name);
    }
}

// value: the guest an interrupted build of that image left, proved to be Spwn's; none when the name of its build guest
// is free. One that cannot be proved is refused.
export async function benchLeft(
    context: Context,
    at: Naming,
    name: string,
): Promise<Left | undefined> {
    const bench = buildGuestOf(name);
    const all = await at.opened.guests(context);
    if (!all.some((one) => folded(one.name) === bench)) {
        return undefined;
    }
    if ((await at.holds?.(context, bench)) !== 'build') {
        const said = `${name} is built in ${bench}, a guest Spwn did not make`;
        throw nameHeld.of(said, byHand(bench));
    }
    const left = await leftOf(context, leavingOf(at));
    const one = left.find((cut) => cut.guest === bench);
    if (one?.ours !== true) {
        throw blocked(`${name} is built in ${bench}`, bench, await benchJudged(context, at, bench));
    }
    return one;
}

// invariant: the guest an interrupted build left is taken away when its identity proves it, so an update asked before
// the engine settled it goes on. One that cannot be proved is left as it is, and so is the image.
export async function benchFree(context: Context, at: Naming, name: string): Promise<void> {
    const one = await benchLeft(context, at, name);
    if (one !== undefined) {
        await taken(context, leavingOf(at), one);
    }
}

// value: a build guest written down as Spwn's, or judged as it would be; a name a machine shows already is refused as the image's own refusal.
export async function marked(asked: Promise<void>, name: string): Promise<void> {
    try {
        await asked;
    } catch (error) {
        throw held(error)?.mode.type === refusal
            ? nameHeld.because(`${name} is built in ${buildGuestOf(name)}`, error)
            : error;
    }
}

// value: the guest an interrupted build left, stopped and removed with the record that says Spwn made it.
// invariant: it goes by its own name as any guest does, and with its image only when it is proved. Any other is left
// whole with its record, which names it to the owner, and refuses the delete of an image that found nothing else.
async function benchRemoved(
    context: Context,
    at: Naming,
    asked: {
        readonly alone: boolean;
        readonly image: string;
        readonly named: boolean;
    },
): Promise<boolean> {
    const { alone, image, named } = asked;
    const bench = named ? image : buildGuestOf(image);
    if ((await at.holds?.(context, bench)) !== 'build' || at.unmark === undefined) {
        return false;
    }
    const one = await benchJudged(context, at, bench);
    if (named) {
        allowed(context, bench, one);
    } else if (one.is === 'doubtful' || one.is === 'strange') {
        if (alone) {
            throw blocked(`${image} is built in ${bench}`, bench, one);
        }
        return false;
    }
    if (one.is === 'ours' || one.is === 'doubtful') {
        if (one.guest.running) {
            await at.opened.stop(context, bench);
        }
        await removed(context, at, bench, one.identity);
    }
    await at.unmark(context, bench);
    return true;
}

// value: whether anything of Spwn's says there is something to delete under a name: the name is one this build fixes, or
// a record of the image or of its build guest has it. With none of them the hypervisor is not asked.
export async function claimed(context: Context, at: Claims, name: string): Promise<boolean> {
    for (const guest of [name, buildGuestOf(name)]) {
        if (fixed(name) || (await at.holds?.(context, guest)) === 'build') {
            return true;
        }
    }
    let recorded = true;
    await attempt(
        (async () => {
            [, recorded] = await at.book.get(context, name);
            recorded ||= (await nextOf(context, at.book, name)) !== undefined;
            recorded ||= await copies(context, at, name);
        })(),
    );
    return recorded;
}

// value: whether there is anything to judge under a name: what `claimed` says, or a guest no record names under a name
// builds and copies are made in, whose refusal says what removes it. A machine of that name is none.
export async function standsAt(context: Context, at: Naming, name: string): Promise<boolean> {
    if (await claimed(context, at, name)) {
        return true;
    }
    if (!besideName(name) || (await at.holds?.(context, name)) === 'machine') {
        return false;
    }
    const { guests } = await foundAt(context, at, name);
    return guests.length > 0;
}

// value: whose the guest under an image's name is. One of a machine is never an image's, nor is one no record names
// under a name this build neither fetches nor makes an image in: there is nothing to delete there.
async function imageJudged(context: Context, at: Naming, name: string, kept: Kept) {
    const machine = (await at.holds?.(context, name)) === 'machine';
    return machine || (!kept.recorded && !fixed(name) && !besideName(name))
        ? ({ is: 'absent' } as const)
        : await judged(context, at.opened, name, kept);
}

// value: a guest that is not Spwn's is said so, running or not. Any other that runs is refused before its doubt is asked.
function deletable(context: Context, name: string, one: Verdict): void {
    if (one.is !== 'absent' && one.is !== 'strange' && one.guest.running) {
        throw running.of(name);
    }
    allowed(context, name, one);
}

// invariant: an image deleted loses its record only once its guest is gone; one that runs is refused, never stopped
// for it. Whose the guest is, is judged before anything is removed. It answers whether there was anything to delete.
async function imageCleared(context: Context, at: Naming, name: string): Promise<boolean> {
    const { record, recorded } = await foundAt(context, at, name);
    const one = await imageJudged(context, at, name, { record, recorded });
    deletable(context, name, one);
    const next = await nextOf(context, at.book, name);
    await nextRemoved(context, at, name);
    if (one.is === 'ours' || one.is === 'doubtful') {
        if (record?.name === name && record.fetched !== '') {
            await withdraw(context, at.book, name, record);
        }
        await removed(context, at, name, one.identity);
    }
    if (recorded) {
        await at.book.delete(context, name);
    }
    const found = recorded || next !== undefined;
    const asked = { alone: !found, image: name, named: false };
    return (await benchRemoved(context, at, asked)) || found;
}

// invariant: the guest a delete of that name would take is judged where the delete judges it, and nothing is removed: one
// that runs, one that is not Spwn's and one nothing can tell are each refused as the delete refuses them. It answers the
// mark of that guest.
export async function judgedFirst(context: Context, at: Naming, name: string): Promise<string> {
    if ((await at.holds?.(context, name)) === 'build' && at.unmark !== undefined) {
        const bench = await benchJudged(context, at, name);
        allowed(context, name, bench);
        return seenOf(name, bench);
    }
    const { record, recorded } = await foundAt(context, at, name);
    const one = (await copies(context, at, name))
        ? await judged(context, at.opened, name, { record, recorded })
        : await imageJudged(context, at, name, { record, recorded });
    deletable(context, name, one);
    return seenOf(name, one);
}

// invariant: the guest an interrupted build or update left goes with its image, or alone when it is named itself.
export async function cleared(context: Context, at: Naming, name: string): Promise<boolean> {
    const asked = { alone: true, image: name, named: true };
    return (
        (await benchRemoved(context, at, asked)) ||
        (await copyRemoved(context, at, name)) ||
        (await imageCleared(context, at, name))
    );
}
