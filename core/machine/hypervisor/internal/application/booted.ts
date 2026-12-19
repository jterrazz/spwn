import type { Context } from '../../../../kernel/confirmation/context.ts';
import { crowded, selfAssigned, unbridged } from '../../contract/modes.ts';
import { fresh, linkLocal } from '../domain/fresh.ts';
import type { Boot } from '../domain/fresh.ts';
import type { Technology } from './gateway/technology.ts';

// invariant: the table of neighbours is read for the guest's own hardware address just before it boots onto the
// network, while it runs nowhere, so every entry it holds is of an earlier boot; a table that cannot be read is
// `unbridged`, and nothing is booted.
export async function beforeBoot(
    context: Context,
    technology: Technology,
    guest: { readonly name: string; readonly onto: string },
): Promise<Boot> {
    try {
        const atBoot = await technology.neighbours(context, guest.name, guest.onto);
        return { at: Date.now(), atBoot, kept: '', onto: guest.onto };
    } catch (error) {
        throw unbridged.because(guest.name, error);
    }
}

// invariant: a boot the technology could not keep or forget fails nothing: the engine still holds it in its memory.
async function carried(keeping: Promise<void>): Promise<void> {
    await keeping.catch(() => undefined);
}

// value: an entry of the table that holds the address alive.
function alive(now: readonly { address: string; expires: number }[], address: string): boolean {
    return now.some((entry) => entry.address === address && entry.expires > 0);
}

// value: the boots onto the network the engine made, one per guest, the last: held in its memory and kept by the
// technology, so an engine opened again over a guest an earlier engine booted onto the network locates it as that one
// did (BRIDGED-FIND, 2026-12-12: the mini's engine opened again lost a guest it had not booted itself). A boot the
// technology could not keep or forget fails no start and no stop; one kept past its end is forgotten at the first
// asking that finds its guest stopped, or replaced at the guest's next start.
export class Booted {
    readonly #boots = new Map<string, Boot>();
    readonly #onNetwork = new Set<string>();

    async made(context: Context, technology: Technology, name: string, boot: Boot): Promise<void> {
        this.#boots.set(name, boot);
        this.#onNetwork.add(name);
        await carried(technology.keep(context, name, boot));
    }

    // value: a guest an earlier engine booted onto the network, found running there as this one opened.
    found(name: string): void {
        this.#onNetwork.add(name);
    }

    async forget(context: Context, technology: Technology, name: string): Promise<void> {
        this.#boots.delete(name);
        this.#onNetwork.delete(name);
        await carried(technology.keep(context, name, undefined));
    }

    // invariant: a Mac on Wi-Fi bridges its guests through one address of its own, and its network leases one guest at
    // a time through it (2026-12-11: a second guest bridged onto the mini's Wi-Fi only ever gave itself 169.254/16,
    // and was leased the moment the first stopped). So a guest is refused onto a Wi-Fi interface while another guest
    // runs on the network, before anything boots. Who holds the network is read from the guests that run and the boots
    // this engine or an earlier one made, never the memory alone, so it outlives an engine's end (BRIDGED-FIND); a kept
    // boot whose guest no longer runs holds nothing, and is forgotten. An interface that is not Wi-Fi, or whose kind
    // cannot be read, refuses nothing here.
    async alone(
        context: Context,
        technology: Technology,
        guest: { readonly name: string; readonly onto: string },
    ): Promise<void> {
        const { name, onto } = guest;
        if (!(await technology.wireless(context, onto))) {
            return;
        }
        const beside: string[] = [];
        for (const other of await technology.guests(context)) {
            if (other.name !== name && (await this.#holds(context, technology, other))) {
                beside.push(other.name);
            }
        }
        if (beside.length > 0) {
            throw crowded.of(`${name}: ${beside.join(', ')} already runs bridged onto ${onto}`);
        }
    }

    // value: whether a guest holds the network: known on it by this engine, or booted onto it by a boot kept, and
    // running; a kept boot of a guest that no longer runs is forgotten.
    async #holds(
        context: Context,
        technology: Technology,
        guest: { readonly name: string; readonly running: boolean },
    ): Promise<boolean> {
        const known =
            this.#onNetwork.has(guest.name) ||
            (await technology.kept(context, guest.name).catch(() => undefined)) !== undefined;
        if (known && !guest.running) {
            await this.forget(context, technology, guest.name);
        }
        return known && guest.running;
    }

    // invariant: a guest booted onto the network, by this engine or by an earlier one whose boot the technology kept, is
    // located only at an entry of its own hardware address newer than that boot, never at an entry that stood at the
    // boot nor at the lease its run behind the Mac left (plan amendment 210); none yet is no address. The first such
    // address is kept for the boot's life, which ends when the guest is found stopped, by the engine or by its own
    // shutdown. From then on that address is the answer and the table only a hint: where the table does not hold it
    // alive, or cannot be read, the address is probed directly once before it is answered, so the Mac asks the wire for
    // it again (plan amendment 212, BRIDGED-FIND). The address proves nothing, the host key that answers at it does. A
    // guest booted onto the network by no engine whose boot is kept is undefined. An entry of 169.254/16 is never that
    // address: a guest newer than its boot only there leased nothing, and is `self-assigned` until it leases
    // (2026-12-11, the mini's Wi-Fi).
    async located(
        context: Context,
        technology: Technology,
        name: string,
    ): Promise<string | undefined> {
        const boot =
            this.#boots.get(name) ?? (await technology.kept(context, name).catch(() => undefined));
        if (boot === undefined) {
            return undefined;
        }
        const guests = await technology.guests(context);
        if (!guests.some((guest) => guest.name === name && guest.running)) {
            await this.forget(context, technology, name);
            return '';
        }
        this.#boots.set(name, boot);
        this.#onNetwork.add(name);
        if (boot.kept !== '') {
            const now = await technology
                .neighbours(context, name, boot.onto)
                .catch(() => undefined);
            if (now === undefined || !alive(now, boot.kept)) {
                await technology.probe(context, boot.onto, boot.kept);
            }
            return boot.kept;
        }
        const now = await technology.neighbours(context, name, boot.onto);
        const since = (Date.now() - boot.at) / 1000;
        const found = fresh(
            boot.atBoot,
            now.filter((entry) => !linkLocal(entry.address)),
            since,
        );
        if (found !== '') {
            const keeping = { ...boot, kept: found };
            this.#boots.set(name, keeping);
            await carried(technology.keep(context, name, keeping));
            return found;
        }
        const assigned = fresh(
            boot.atBoot,
            now.filter((entry) => linkLocal(entry.address)),
            since,
        );
        if (assigned !== '') {
            throw selfAssigned.of(`${name} at ${assigned}`);
        }
        return found;
    }
}
