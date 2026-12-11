import type { Context } from '../../../../kernel/confirmation/context.ts';
import { crowded, selfAssigned, unbridged } from '../../contract/modes.ts';
import { fresh, linkLocal } from '../domain/fresh.ts';
import type { Neighbour } from '../domain/fresh.ts';
import type { Technology } from './gateway/technology.ts';

// value: a boot onto the network as the engine made it: the interface, the entries of the guest's own hardware address
// the table of neighbours held as it booted, when that table was read, in milliseconds of the clock, and the first
// address newer than the boot once one was seen.
type Boot = {
    readonly at: number;
    readonly atBoot: readonly Neighbour[];
    kept?: string;
    readonly onto: string;
};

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
        return { at: Date.now(), atBoot, onto: guest.onto };
    } catch (error) {
        throw unbridged.because(guest.name, error);
    }
}

// value: the boots onto the network the engine made, held in its memory alone, one per guest, the last.
export class Booted {
    readonly #boots = new Map<string, Boot>();
    readonly #onNetwork = new Set<string>();

    made(name: string, boot: Boot): void {
        this.#boots.set(name, boot);
        this.#onNetwork.add(name);
    }

    // value: a guest an earlier engine booted onto the network, found running there as this one opened.
    found(name: string): void {
        this.#onNetwork.add(name);
    }

    forget(name: string): void {
        this.#boots.delete(name);
        this.#onNetwork.delete(name);
    }

    // invariant: a Mac on Wi-Fi bridges its guests through one address of its own, and its network leases one guest at
    // a time through it (2026-12-11: a second guest bridged onto the mini's Wi-Fi only ever gave itself 169.254/16,
    // and was leased the moment the first stopped). So a guest is refused onto a Wi-Fi interface while another guest
    // this engine knows on the network runs, before anything boots; an interface that is not Wi-Fi, or whose kind
    // cannot be read, refuses nothing here.
    async alone(
        context: Context,
        technology: Technology,
        guest: { readonly name: string; readonly onto: string },
    ): Promise<void> {
        const { name, onto } = guest;
        const others = [...this.#onNetwork].filter((one) => one !== name);
        if (others.length === 0 || !(await technology.wireless(context, onto))) {
            return;
        }
        const guests = await technology.guests(context);
        const beside = others.filter((one) =>
            guests.some((running) => running.name === one && running.running),
        );
        if (beside.length > 0) {
            throw crowded.of(`${name}: ${beside.join(', ')} already runs bridged onto ${onto}`);
        }
    }

    // invariant: a guest this engine booted onto the network is located only at an entry of its own hardware address
    // newer than that boot, never at an entry that stood at the boot nor at the lease its run behind the Mac left (plan
    // amendment 210); none yet is no address. The first such address is kept for the boot's life, which ends when the
    // guest is found stopped, by the engine or by its own shutdown; the table is read again at each asking, and where it
    // no longer holds that address alive, the address is probed once before it is answered, so the Mac asks the wire for
    // it again (plan amendment 212). The address proves nothing, the host key that answers at it does. A guest it did
    // not boot there is undefined. An entry of 169.254/16 is never that address: a guest newer than its boot only there
    // leased nothing, and is `self-assigned` until it leases (2026-12-11, the mini's Wi-Fi).
    async located(
        context: Context,
        technology: Technology,
        name: string,
    ): Promise<string | undefined> {
        const boot = this.#boots.get(name);
        if (boot === undefined) {
            return undefined;
        }
        const guests = await technology.guests(context);
        if (!guests.some((guest) => guest.name === name && guest.running)) {
            this.forget(name);
            return '';
        }
        const now = await technology.neighbours(context, name, boot.onto);
        const { kept } = boot;
        if (kept === undefined) {
            const since = (Date.now() - boot.at) / 1000;
            const found = fresh(
                boot.atBoot,
                now.filter((entry) => !linkLocal(entry.address)),
                since,
            );
            if (found !== '') {
                boot.kept = found;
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
        if (!now.some((entry) => entry.address === kept && entry.expires > 0)) {
            await technology.probe(context, boot.onto, kept);
        }
        return kept;
    }
}
