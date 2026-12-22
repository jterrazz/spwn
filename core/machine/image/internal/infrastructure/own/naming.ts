import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held, refused as refusal } from '../../../../../kernel/failure/failure.ts';
import { nameHeld, occupied, running } from '../../../contract/modes.ts';
import { buildGuestOf } from '../../domain/image.ts';
import { copies, copyRemoved, nextOf, nextRemoved } from './copy.ts';
import { fixed, folded, foundAt, removed } from './found.ts';
import type { Claims, Naming } from './found.ts';
import { leftOf, taken } from './interrupted.ts';
import type { Leaving } from './interrupted.ts';
import { withdraw } from './reclaim.ts';
import { attempt } from './undo.ts';
import { allowed, blocked, doubtfulOut, judged } from './verdict.ts';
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
    const guest = rows.find((row) => row.guest === bench)?.identity ?? '';
    return await judged(context, at.opened, bench, { record: { guest }, recorded: true });
}

// invariant: a record alone never holds a name: once the hypervisor lists no guest under it, nothing is left to
// protect. A list that cannot be read clears nothing. Any guest there is left whole, and the refusal says what frees the
// name: the person's own tool for a guest that is not Spwn's, a delete for any other.
export async function freed(context: Context, at: Naming, name: string): Promise<void> {
    const { guests, record, recorded } = await foundAt(context, at, name);
    if (guests.some((guest) => guest.running)) {
        throw running.of(name);
    }
    if (guests.length === 0) {
        if (recorded) {
            await at.book.delete(context, name);
        }
        return;
    }
    if ((await at.holds?.(context, name)) === 'machine') {
        throw nameHeld.of(`${name} is a machine`);
    }
    if (!recorded && !fixed(name)) {
        throw nameHeld.of(`${name} is a guest Spwn did not make`);
    }
    const one = await judged(context, at.opened, name, { record, recorded });
    allowed(name, one, true);
    const run =
        one.is === 'doubtful' ? doubtfulOut(name) : `spwn images delete ${name} --confirm ${name}`;
    throw occupied.of(name, `\`${run}\``);
}

// invariant: the guest an interrupted build left is taken away when its identity proves it, so an update asked before
// the engine settled it goes on. One that cannot be proved is left as it is, and so is the image.
export async function benchFree(context: Context, at: Naming, name: string): Promise<void> {
    const bench = buildGuestOf(name);
    const all = await at.opened.guests(context);
    if (!all.some((one) => folded(one.name) === bench)) {
        return;
    }
    if ((await at.holds?.(context, bench)) !== 'build') {
        throw nameHeld.of(`${name} is built in ${bench}, a guest Spwn did not make`);
    }
    const leaving = leavingOf(at);
    const left = await leftOf(context, leaving);
    const one = left.find((cut) => cut.guest === bench);
    if (one?.ours !== true) {
        throw blocked(`${name} is built in ${bench}`, bench, await benchJudged(context, at, bench));
    }
    await taken(context, leaving, one);
}

// value: a build guest written down as Spwn's; a name a machine shows already is refused as the image's own refusal.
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
        readonly typed: boolean;
    },
): Promise<boolean> {
    const { alone, image, named, typed } = asked;
    const bench = named ? image : buildGuestOf(image);
    if ((await at.holds?.(context, bench)) !== 'build' || at.unmark === undefined) {
        return false;
    }
    const one = await benchJudged(context, at, bench);
    if (named) {
        allowed(bench, one, typed);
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

// value: whose the guest under an image's name is. One of a machine is never an image's, nor is one no record names
// under a name this build does not fetch: there is nothing to delete there.
async function imageJudged(context: Context, at: Naming, name: string, kept: Kept) {
    const machine = (await at.holds?.(context, name)) === 'machine';
    return machine || (!kept.recorded && !fixed(name))
        ? ({ is: 'absent' } as const)
        : await judged(context, at.opened, name, kept);
}

// value: a guest that is not Spwn's is said so, running or not. Any other that runs is refused before its doubt is asked.
function deletable(name: string, one: Verdict, typed: boolean): void {
    if (one.is !== 'absent' && one.is !== 'strange' && one.guest.running) {
        throw running.of(name);
    }
    allowed(name, one, typed);
}

// invariant: an image deleted loses its record only once its guest is gone; one that runs is refused, never stopped
// for it. Whose the guest is, is judged before anything is removed. It answers whether there was anything to delete.
async function imageCleared(
    context: Context,
    at: Naming,
    name: string,
    typed: boolean,
): Promise<boolean> {
    const { record, recorded } = await foundAt(context, at, name);
    const one = await imageJudged(context, at, name, { record, recorded });
    deletable(name, one, typed);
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
    const asked = { alone: !found, image: name, named: false, typed: false };
    return (await benchRemoved(context, at, asked)) || found;
}

// invariant: the guest a delete of that name would take is judged where the delete judges it, and nothing is removed: one
// that runs, one that is not Spwn's and one nothing can tell are each refused as the delete refuses them.
export async function judgedFirst(
    context: Context,
    at: Naming,
    name: string,
    typed: boolean,
): Promise<void> {
    if ((await at.holds?.(context, name)) === 'build' && at.unmark !== undefined) {
        allowed(name, await benchJudged(context, at, name), typed);
        return;
    }
    const { record, recorded } = await foundAt(context, at, name);
    const one = (await copies(context, at, name))
        ? await judged(context, at.opened, name, { record, recorded })
        : await imageJudged(context, at, name, { record, recorded });
    deletable(name, one, typed);
}

// invariant: the guest an interrupted build or update left goes with its image, or alone when it is named itself.
export async function cleared(
    context: Context,
    at: Naming,
    name: string,
    typed: boolean,
): Promise<boolean> {
    const asked = { alone: true, image: name, named: true, typed };
    return (
        (await benchRemoved(context, at, asked)) ||
        (await copyRemoved(context, at, name, typed)) ||
        (await imageCleared(context, at, name, typed))
    );
}
