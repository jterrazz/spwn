import { phased } from '../../../../../kernel/command/phased.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken as guestTaken, missing } from '../../../../hypervisor/contract/modes.ts';
import { noImage, noMachine, taken } from '../../../contract/modes.ts';
import { disk } from '../../domain/machine.ts';
import type { Order } from '../../domain/machine.ts';
import { free, holding, unheld } from '../../domain/name.ts';
import { unread, written } from './record.ts';
import type { Record } from './record.ts';
import { is, joined, utc, withoutCancel } from './said.ts';
import { shares } from './shares.ts';
import type { Housing } from './shares.ts';

// value: what a make reads of the host that makes the machine: its records, its clock, and the owner's home.
export type Making = Housing & { readonly book: Book<Record>; readonly clock: () => Date };

function refused(name: string, image: string, error: unknown): unknown {
    if (is(error, guestTaken)) {
        return taken.because(name, failure(error)?.unwrap());
    }
    if (is(error, missing)) {
        return noImage.of(image);
    }
    return error;
}

// invariant: a make that fails leaves nothing: its guest, when one was made, is deleted before its record, so a guest
// of the engine's making is never left without one.
async function forget(
    context: Context,
    book: Book<Record>,
    made: { readonly id: string; readonly opened: Hypervisor | undefined },
    why: unknown,
): Promise<unknown> {
    const kept = withoutCancel(context);
    try {
        await made.opened?.delete(kept, made.id);
        await book.delete(kept, made.id);
    } catch (error) {
        return joined(why, error);
    }
    return why;
}

// invariant: every record is judged, its guest made or not: a name whose fold a record holds as its id or its folded
// name is taken, and an id a guest, a record or a record's folded name holds is never made over: the machine takes the
// first of `<id>-2`, `<id>-3`… none holds. Its record is written under that id, its system unread, and the id answered.
async function claimed(
    context: Context,
    host: Making,
    guests: readonly Guest[],
    order: Order,
): Promise<string> {
    const { ephemeral, image, mounts, name } = order;
    const [records] = await host.book.list(context);
    const held = records.map((row) => row.document);
    unheld(held, name, '');
    const id = free(
        order.id,
        holding(
            held,
            guests.map((guest) => guest.name),
        ),
    );
    await host.book.amend(context, id, (_kept, found) => {
        if (found) {
            throw taken.of(name);
        }
        return written({
            ephemeral,
            id,
            image,
            made: utc(host.clock),
            mounts,
            name,
            system: unread,
        });
    });
    return id;
}

// invariant: a make is three phases that hold nothing between them (plan amendment 174, JUDGEMENT-2026-12-05 section
// 1.4): under the claim, the record that says Spwn makes the machine is written, its system unread, before anything
// else; then an image this Mac does not hold is fetched, holding nothing; then, under the make, the guest is made from
// it. The record is written before the guest, so no guest of the engine's making is ever left without one; a make that
// fails takes its record back, and its guest when one was made. The make answers the id its record was written under.
// A disk under the image's, or under 256G for a machine running macOS, is refused; a machine running macOS made from
// an image of a smaller disk is given 256G.
export async function created(
    context: Context,
    host: Making,
    opened: Hypervisor,
    order: Order,
): Promise<string> {
    const phases = phased(context);
    const { image } = order;
    await shares(context, host, order.mounts);
    const [id, held] = await phases.claimed(async () => {
        const guests = await opened.guests(context);
        const source = guests.find((guest) => guest.name === image);
        if (source !== undefined) {
            disk(order.name, '', source.disk, order.size.disk);
        }
        return [await claimed(context, host, guests, order), source !== undefined] as const;
    });
    try {
        if (!held) {
            await phases.fetched(image);
        }
    } catch (error) {
        throw await forget(context, host.book, { id, opened: undefined }, error);
    }
    return await phases.made(
        { id, image },
        async () => await guestMade(context, host, opened, { id, order }),
    );
}

// value: the image a make makes its guest from, as the hypervisor holds it now; one still absent once its fetch ended
// is refused as no image, and a disk under it as small, each taking the make's record back.
async function sourced(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly id: string; readonly order: Order },
): Promise<Guest> {
    const { image, name, size } = asked.order;
    try {
        const guests = await opened.guests(context);
        const source = guests.find((guest) => guest.name === image);
        if (source === undefined) {
            throw noImage.of(image);
        }
        disk(name, '', source.disk, size.disk);
        return source;
    } catch (error) {
        throw await forget(context, host.book, { id: asked.id, opened: undefined }, error);
    }
}

// invariant: the make's own phase: a record a delete took since its claim makes no guest, and an image still absent
// once its fetch ended is refused as no image, once, never fetched again.
async function guestMade(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly id: string; readonly order: Order },
): Promise<string> {
    const { id, order } = asked;
    const { image, name } = order;
    const [claim] = await host.book.get(context, id);
    if (claim === undefined) {
        throw noMachine.of(name);
    }
    const source = await sourced(context, host, opened, asked);
    let system: string;
    try {
        ({ system } = await opened.create(context, id, image));
    } catch (error) {
        throw await forget(
            context,
            host.book,
            { id, opened: undefined },
            refused(name, image, error),
        );
    }
    try {
        const given = disk(name, system, source.disk, order.size.disk);
        await opened.resize(context, id, {
            cpus: order.size.cpus,
            disk: given,
            memory: order.size.memory,
        });
    } catch (error) {
        throw await forget(context, host.book, { id, opened }, error);
    }
    await host.book.amend(context, id, (kept) => {
        if (kept === undefined) {
            throw noMachine.of(name);
        }
        return written({ ...kept, system });
    });
    return id;
}

// invariant: a guest another brick of the engine makes, an image's build guest, is written down as Spwn's before it is
// made, under an id no guest, no record and no record's folded name holds, named by it, with the image it is made from
// and its system unread; its record is taken back by the brick that made it, once its guest is gone.
export async function marked(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly image: string; readonly name: string },
): Promise<void> {
    const { image, name } = asked;
    const guests = await opened.guests(context);
    const [records] = await host.book.list(context);
    const held = holding(
        records.map((row) => row.document),
        guests.map((guest) => guest.name),
    );
    if (held(name)) {
        throw taken.of(name);
    }
    await host.book.amend(context, name, (_kept, found) => {
        if (found) {
            throw taken.of(name);
        }
        return written({ id: name, image, made: utc(host.clock), name, system: unread });
    });
}
