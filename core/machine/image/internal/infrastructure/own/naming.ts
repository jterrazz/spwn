import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held, refused as refusal } from '../../../../../kernel/failure/failure.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { nameHeld, occupied, running } from '../../../contract/modes.ts';
import { buildGuestOf, fetched } from '../../domain/image.ts';
import type { Handed } from './build.ts';
import { withdraw } from './reclaim.ts';
import type { ImageRecord } from './record.ts';
import { attempt, refused } from './undo.ts';

// value: what is read to say who holds an image's name: the records, the guests, and whose a guest is by the records
// of the machines, `build` for one an image was being built in.
export type Naming = {
    readonly book: Book<ImageRecord>;
    readonly holds: Handed['holds'];
    readonly opened: Hypervisor;
    readonly unmark: Handed['unmark'] | undefined;
};

type Claims = Pick<Naming, 'book' | 'holds'>;

type Found = {
    readonly guests: readonly Guest[];
    readonly record: ImageRecord | undefined;
    readonly recorded: boolean;
};

// invariant: a record no program can read still claims the name it is kept under.
async function foundAt(context: Context, at: Naming, name: string): Promise<Found> {
    const all = await at.opened.guests(context);
    const guests = all.filter((one) => one.name.trim().toLowerCase().normalize('NFC') === name);
    let recorded = true;
    let record: ImageRecord | undefined;
    await attempt(
        (async () => {
            [record, recorded] = await at.book.get(context, name);
        })(),
    );
    return { guests, record, recorded };
}

function fixed(name: string): boolean {
    return fetched.some((one) => one.name === name);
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
    throw occupied.of(
        recorded
            ? name
            : `${name}: no record says Spwn made the guest of that name, and deleting it removes its disk`,
    );
}

// invariant: a guest left by an interrupted build is Spwn's by its machine record, and goes with its image.
export async function benchFree(context: Context, at: Naming, name: string): Promise<void> {
    const bench = buildGuestOf(name);
    const all = await at.opened.guests(context);
    if (!all.some((one) => one.name === bench)) {
        return;
    }
    if ((await at.holds?.(context, bench)) === 'build') {
        throw occupied.of(`${name}: an interrupted build left ${bench}`);
    }
    throw nameHeld.of(`${name} is built in ${bench}, a guest Spwn did not make`);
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

async function removed(context: Context, at: Naming, name: string): Promise<void> {
    const thrown = await attempt(at.opened.delete(context, name));
    if (thrown !== undefined) {
        throw refused(name, thrown);
    }
}

async function benchRemoved(context: Context, at: Naming, name: string): Promise<boolean> {
    const bench = buildGuestOf(name);
    if ((await at.holds?.(context, bench)) !== 'build' || at.unmark === undefined) {
        return false;
    }
    const all = await at.opened.guests(context);
    const guest = all.find((one) => one.name === bench);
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
    if (fixed(name) || (await at.holds?.(context, buildGuestOf(name))) === 'build') {
        return true;
    }
    let recorded = true;
    await attempt(
        (async () => {
            [, recorded] = await at.book.get(context, name);
        })(),
    );
    return recorded;
}

// invariant: an image deleted loses its record only once its guest is gone; one that runs is refused, never stopped
// for it. A machine's guest is never an image's to delete. A guest no record holds goes only from a name this build
// fixes, which no other filename can replace. It answers whether there was anything to delete.
export async function cleared(context: Context, at: Naming, name: string): Promise<boolean> {
    const { guests, record, recorded } = await foundAt(context, at, name);
    const machine = (await at.holds?.(context, name)) === 'machine';
    const ours = machine
        ? []
        : guests.filter((guest) => fixed(name) || (recorded && guest.name === name));
    if (ours.some((guest) => guest.running)) {
        throw running.of(name);
    }
    if (record?.name === name && record.guest !== undefined && ours.length > 0) {
        await withdraw(context, at.book, name);
    }
    for (const guest of ours) {
        await removed(context, at, guest.name);
    }
    if (recorded) {
        await at.book.delete(context, name);
    }
    const bench = await benchRemoved(context, at, name);
    return recorded || ours.length > 0 || bench;
}
