import { phased } from '../../../../../kernel/call/phased.ts';
import { stopping } from '../../../../../kernel/call/stopped.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken as guestTaken, missing } from '../../../../hypervisor/contract/modes.ts';
import { lowSpace, noImage, noMachine, taken } from '../../../contract/modes.ts';
import { disk } from '../../domain/machine.ts';
import type { Order } from '../../domain/machine.ts';
import { holding } from '../../domain/name.ts';
import { available, capacityOf } from './available.ts';
import { forgetOf } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { holderOf } from './holder.ts';
import { unread, written } from './record.ts';
import type { Record } from './record.ts';
import { is, joined, utc, withoutCancel } from './said.ts';
import { shares } from './shares.ts';
import type { Housing } from './shares.ts';

// value: what a make reads of the host that makes the machine: its records, its clock, the owner's home, what follows a
// machine by its name outside the memory, and the forgetting of a creation whose record a failed make takes back.
export type Making = Housing & {
    readonly locks?: ((context: Context, image: string) => Promise<boolean>) | undefined;
    readonly pressure?: ((context: Context, disk: number) => Promise<string>) | undefined;
    readonly book: Book<Record>;
    readonly benches?: { readonly started: (one: Record) => void };
    readonly clock: () => Date;
    readonly follow?: ((context: Context, from: string, to: string) => Promise<void>) | undefined;
    readonly forget?: Forgetting | undefined;
};

function refused(name: string, image: string, error: unknown): unknown {
    if (is(error, guestTaken)) {
        return taken.because(name, failure(error)?.unwrap());
    }
    if (is(error, missing)) {
        return noImage.of(image);
    }
    return error;
}

// value: the make a step of it acts for: the id its claim wrote, the token it wrote there, and the hypervisor its guest
// was made by, none before its guest.
type Claim = {
    readonly id: string;
    readonly opened: Hypervisor | undefined;
    readonly token: string;
};

// value: whether a record holds the make's token, none for a make no engine staged.
function claimedBy(found: Record | undefined, token: string): found is Record {
    return found !== undefined && (found.operation ?? '') === token;
}

// invariant: a make that fails leaves nothing of its own and touches nothing of another's (plan amendment 179): the
// guest it made, when it made one, is deleted, then its record, and only a record that holds its token, so a guest of
// the engine's making is never left without one and a record another make wrote is left whole. The creation of a
// record it took back is then forgotten, as a delete forgets it (FORGET-ON-DELETE read finding 4).
async function forget(context: Context, host: Making, made: Claim, why: unknown): Promise<unknown> {
    const kept = withoutCancel(context);
    try {
        const [found] = await host.book.get(kept, made.id);
        await made.opened?.delete(kept, made.id);
        if (claimedBy(found, made.token)) {
            await host.book.delete(kept, made.id);
            await forgetOf(kept, found, host.forget);
        }
    } catch (error) {
        return joined(why, error);
    }
    return why;
}

// invariant: every record is judged, its guest made or not: a name whose fold a record holds as its id or its folded
// name is taken, and an id a guest, a record or a record's folded name holds is never made over: the machine takes the
// first of `<id>-2`, `<id>-3`… none holds. Its record is written under that id, its system unread, with the make's
// token and the network asked, and the id answered. The name is the machine's from then on: what followed it to one
// that had it before no longer does.
async function claimed(
    context: Context,
    host: Making,
    guests: readonly Guest[],
    asked: { readonly order: Order; readonly token: string },
): Promise<string> {
    const { order, token } = asked;
    const { ephemeral, image, mounts, name, network } = order;
    const id = await available(context, host, guests, order);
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
            network,
            operation: token,
            system: unread,
        });
    });
    await host.follow?.(context, '', name).catch(() => undefined);
    return id;
}

// invariant: a make is three phases that hold nothing between them (plan amendment 174, JUDGEMENT-2026-12-05 section
// 1.4): under the claim, the record that says Spwn makes the machine is written, its system unread, before anything
// else; then an image this Mac does not hold is fetched, holding nothing; then, under the make, the guest is made from
// it. The record is written before the guest, so no guest of the engine's making is ever left without one; a make that
// fails takes its record back, and its guest when one was made. The make answers the id its record was written under.
// A disk under the image's, or under 256G for a machine running macOS, is refused; a machine running macOS made from
// an image of a smaller disk is given 256G.
// invariant: a make that fails or is cancelled between its claim and its make takes its record back under its claim's
// keys again, whatever cancelled it, so no claim of another make writes between its read of the record and its delete
// (plan amendment 179).
export async function created(
    context: Context,
    host: Making,
    opened: Hypervisor,
    order: Order,
): Promise<string> {
    const phases = phased(context);
    const { image } = order;
    const { token } = phases;
    await shares(context, host, order.mounts);
    const found: { source?: Guest } = {};
    const id = await phases.claimed(async () => {
        const guests = await opened.guests(context);
        const source = guests.find((guest) => guest.name === image);
        if (source !== undefined) {
            disk(order.name, '', source.disk, order.size.disk);
            found.source = source;
        }
        return await claimed(context, host, guests, { order, token });
    });
    const held = found.source !== undefined;
    const claim = { id, opened: undefined, token };
    let making = false;
    try {
        const failed = held ? undefined : await phases.fetched(image);
        return await phases.made({ id, image }, async () => {
            making = true;
            return await guestMade(context, host, opened, { claim, failed, order });
        });
    } catch (error) {
        if (making) {
            throw error;
        }
        throw await phases
            .undone(async () => await forget(context, host, claim, error))
            .catch((error_: unknown) => joined(error, error_));
    }
}

// invariant: a machine not made is deleted only once the make its record names by its token, when one still runs, is
// cancelled: that make never runs on without its record (plan amendment 179). Then its record alone is taken.
export async function unclaimed(context: Context, book: Book<Record>, id: string): Promise<void> {
    const [kept] = await book.get(context, id);
    if (kept?.operation !== undefined) {
        stopping(context)(kept.operation);
    }
    await book.delete(context, id);
}

// value: what a make is handed to make its guest: its claim, why its fetch failed, none when it did not, and its order.
type Asked = { readonly claim: Claim; readonly failed: unknown; readonly order: Order };

// value: the image a make makes its guest from, as the hypervisor holds it now; one still absent once its fetch ended
// is refused as no image, because of the fetch's failure when it failed, and a disk under it as small, each taking
// the make's record back.
async function sourced(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: Asked,
): Promise<Guest> {
    const { image } = asked.order;
    try {
        const guests = await opened.guests(context);
        const source = guests.find((guest) => guest.name === image);
        if (source === undefined) {
            throw asked.failed === undefined
                ? noImage.of(image)
                : noImage.because(image, asked.failed);
        }
        await capacityOf(context, host, asked.order, { source });
        return source;
    } catch (error) {
        throw await forget(context, host, asked.claim, error);
    }
}

// value: whether the image a machine is made from is locked down, as its record keeps it; nothing where no image says.
async function policyOf(
    context: Context,
    host: Making,
    image: string,
): Promise<{ readonly lockdown?: boolean }> {
    const lockdown = await host.locks?.(context, image);
    return lockdown === undefined ? {} : { lockdown };
}

// invariant: the make's own phase: a record that no longer holds the make's token, one a delete took since its claim
// or one another make wrote after it, makes no guest and is left whole (plan amendment 179), and an image still absent
// once its fetch ended is refused as no image, once, never fetched again. The record's token goes once it is made.
async function guestMade(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: Asked,
): Promise<string> {
    const { claim, order } = asked;
    const { id, token } = claim;
    const { image, name } = order;
    const [kept] = await host.book.get(context, id);
    if (!claimedBy(kept, token)) {
        throw noMachine.of(name);
    }
    const source = await sourced(context, host, opened, asked);
    let system: string;
    try {
        ({ system } = await opened.create(context, id, image));
    } catch (error) {
        throw await forget(context, host, claim, refused(name, image, error));
    }
    const guest = { ...claim, opened };
    try {
        const given = disk(name, system, source.disk, order.size.disk);
        if (given > (order.size.disk || source.disk)) {
            const reason = await host.pressure?.(context, given);
            if (reason !== undefined && reason !== '') {
                throw lowSpace.of(reason);
            }
        }
        await opened.resize(context, id, {
            cpus: order.size.cpus,
            disk: given,
            memory: order.size.memory,
        });
        const policy = await policyOf(context, host, image);
        const identity = await identityOf(opened, context, id, true);
        let finished: Record | undefined;
        await host.book.amend(context, id, (found) => {
            if (!claimedBy(found, token)) {
                throw noMachine.of(name);
            }
            const made = { ...found, guest: identity, operation: '', system, ...policy };
            finished =
                found.ephemeral === true ? { ...made, completed: host.clock().toJSON() } : made;
            return written(finished);
        });
        if (finished !== undefined) {
            host.benches?.started(finished);
        }
    } catch (error) {
        throw await forget(context, host, guest, error);
    }
    return id;
}

// invariant: the name of a build guest is refused when a guest, a record or a record's folded name holds it, and
// nothing is changed. A record an interrupted build left holds nothing once the hypervisor lists no guest under its
// name, or once that guest is to go first (`clears`). It answers whether such a record is left to clear.
export async function markable(
    context: Context,
    { book }: Pick<Making, 'book'>,
    opened: Hypervisor,
    { clears, name }: { readonly clears: boolean; readonly name: string },
): Promise<boolean> {
    const all = await opened.guests(context);
    const guests = all.map((guest) => guest.name).filter((guest) => !clears || guest !== name);
    const left = !guests.includes(name) && (await holderOf(context, book, name)) === 'build';
    const [records] = await book.list(context);
    const others = records.filter((row) => !left || row.key !== name).map((row) => row.document);
    const [, found] = left ? [undefined, false] : await book.get(context, name);
    if (found || holding(others, guests)(name)) {
        throw taken.of(name);
    }
    return left;
}

// invariant: a guest another brick of the engine makes, an image's build guest, is written down as Spwn's before it is
// made, under an id nothing holds, named by it, with the image it is made from and its system unread; its record is
// taken back by the brick that made it, once its guest is gone.
export async function marked(
    context: Context,
    host: Making,
    opened: Hypervisor,
    asked: { readonly image: string; readonly name: string },
): Promise<void> {
    const { image, name } = asked;
    if (await markable(context, host, opened, { clears: false, name })) {
        await host.book.delete(context, name);
    }
    await host.book.amend(context, name, (_kept, found) => {
        if (found) {
            throw taken.of(name);
        }
        return written({ id: name, image, made: utc(host.clock), name, system: unread });
    });
}
