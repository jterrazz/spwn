import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unbridged } from '../../contract/modes.ts';
import { fresh } from '../domain/fresh.ts';
import type { Neighbour } from '../domain/fresh.ts';
import type { Technology } from './gateway/technology.ts';

// value: a boot onto the network as the engine made it: the interface, the entries of the guest's own hardware address
// the table of neighbours held as it booted, and when that table was read, in milliseconds of the clock.
type Boot = { readonly at: number; readonly atBoot: readonly Neighbour[]; readonly onto: string };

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

    made(name: string, boot: Boot): void {
        this.#boots.set(name, boot);
    }

    forget(name: string): void {
        this.#boots.delete(name);
    }

    // invariant: a guest this engine booted onto the network is located only at an entry of its own hardware address
    // newer than that boot, read again at each asking, never at an entry that stood at the boot nor at the lease its run
    // behind the Mac left (plan amendment 210); none yet is no address. A guest it did not boot there is undefined.
    async located(
        context: Context,
        technology: Technology,
        name: string,
    ): Promise<string | undefined> {
        const boot = this.#boots.get(name);
        if (boot === undefined) {
            return undefined;
        }
        const now = await technology.neighbours(context, name, boot.onto);
        return fresh(boot.atBoot, now, (Date.now() - boot.at) / 1000);
    }
}
