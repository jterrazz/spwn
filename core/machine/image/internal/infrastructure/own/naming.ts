import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held, refused as refusal } from '../../../../../kernel/failure/failure.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { buildLeft, nameHeld, occupied, running } from '../../../contract/modes.ts';
import { buildGuestOf } from '../../domain/image.ts';
import { copies, copyRemoved, nextOf, nextRemoved } from './copy.ts';
import { fixed, folded, foundAt, removed, sight } from './found.ts';
import type { Claims, Naming } from './found.ts';
import { leftOf, taken } from './interrupted.ts';
import type { Leaving } from './interrupted.ts';
import { withdraw } from './reclaim.ts';
import { attempt } from './undo.ts';

function leavingOf(at: Naming): Leaving {
    const { opened, underway, unfinished, unmark } = at;
    return {
        open: async () => await Promise.resolve(opened),
        ...(underway && { underway }),
        ...(unfinished && { unfinished }),
        ...(unmark && { unmark }),
    };
}

// value: whether the identity kept of a build guest and the one there now are both known, and not the same.
async function others(context: Context, at: Naming, bench: string): Promise<boolean> {
    const rows = (await at.unfinished?.(context)) ?? [];
    const kept = rows.find((row) => row.guest === bench)?.identity ?? '';
    const there = await identityOf(at.opened, context, bench);
    return kept !== '' && there !== '' && kept !== there;
}

// value: a name held already, with what is known of the guest that has it.
async function whose(context: Context, at: Naming, name: string): Promise<string> {
    const { record, recorded } = await foundAt(context, at, name);
    if (!recorded) {
        return `${name}: no record says Spwn made the guest of that name, and deleting it removes its disk`;
    }
    const { proof } = await sight(context, at.opened, name, record?.guest ?? '');
    if (proof === 'other' || (record?.guest === undefined && record?.foreign === true)) {
        return `${name}: the guest of that name is not the one Spwn made, and deleting it removes its disk`;
    }
    return proof === 'same' || record?.guest === undefined
        ? name
        : `${name}: Spwn could not prove that the guest of that name is the one it made. Ask again before deleting it, which removes its disk`;
}

// invariant: a record alone never holds a name: once the hypervisor lists no guest under it, nothing is left to
// protect. A list that cannot be read clears nothing. Any guest there is left whole, and the refusal names the
// command that frees the name.
export async function freed(context: Context, at: Naming, name: string): Promise<void> {
    const { guests, recorded } = await foundAt(context, at, name);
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
    throw occupied.of(await whose(context, at, name));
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
        throw buildLeft.of(`${name} is built in ${bench}`);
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
// invariant: with its image, one whose identity is known and is another's now is left whole with its record. Asked by
// its own name, it goes.
async function benchRemoved(
    context: Context,
    at: Naming,
    asked: { readonly bench: string; readonly named: boolean },
): Promise<boolean> {
    const { bench, named } = asked;
    if ((await at.holds?.(context, bench)) !== 'build' || at.unmark === undefined) {
        return false;
    }
    const all = await at.opened.guests(context);
    const guest = all.find((one) => one.name === bench);
    if (guest !== undefined && !named && (await others(context, at, bench))) {
        return false;
    }
    if (guest?.running === true) {
        await at.opened.stop(context, bench);
    }
    if (guest !== undefined) {
        await removed(context, at, bench);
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

// value: whether a delete of that image takes a guest: any under a name this build fixes, its own only for another.
function its(guest: string, name: string, recorded: boolean): boolean {
    return fixed(name) || (recorded && guest === name);
}

function still(ours: readonly Guest[], name: string): void {
    if (ours.some((guest) => guest.running)) {
        throw running.of(name);
    }
}

// invariant: an image deleted loses its record only once its guest is gone; one that runs is refused, never stopped
// for it. A machine's guest is never an image's to delete. A guest no record holds goes only from a name this build
// fixes, which no other filename can replace. It answers whether there was anything to delete.
async function imageCleared(context: Context, at: Naming, name: string): Promise<boolean> {
    const { guests, record, recorded } = await foundAt(context, at, name);
    const machine = (await at.holds?.(context, name)) === 'machine';
    const ours = machine ? [] : guests.filter((guest) => its(guest.name, name, recorded));
    still(ours, name);
    const next = await nextOf(context, at.book, name);
    await nextRemoved(context, at, name);
    if (record?.name === name && record.fetched !== '' && ours.length > 0) {
        await withdraw(context, at.book, name, record);
    }
    for (const guest of ours) {
        await removed(context, at, guest.name);
    }
    if (recorded) {
        await at.book.delete(context, name);
    }
    const bench = await benchRemoved(context, at, { bench: buildGuestOf(name), named: false });
    return recorded || ours.length > 0 || bench || next !== undefined;
}

// invariant: the guest an interrupted build or update left goes with its image, or alone when it is named itself.
export async function cleared(context: Context, at: Naming, name: string): Promise<boolean> {
    return (
        (await benchRemoved(context, at, { bench: name, named: true })) ||
        (await copyRemoved(context, at, name)) ||
        (await imageCleared(context, at, name))
    );
}
