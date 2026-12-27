import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { identityOf, provedBy } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor, Proof } from '../../../../hypervisor/contract/hypervisor.ts';
import { fetched } from '../../domain/image.ts';
import type { Handed } from './build.ts';
import type { ImageRecord } from './record.ts';
import { attempt, refused } from './undo.ts';

// value: what is read to say who holds an image's name: the records, the guests, and whose a guest is by the records
// of the machines, `build` for one an image was being built in.
export type Naming = {
    readonly book: Book<ImageRecord>;
    readonly holds: Handed['holds'];
    readonly markable?: Handed['markable'];
    readonly opened: Hypervisor;
    readonly underway?: Handed['underway'];
    readonly unfinished?: Handed['unfinished'];
    readonly unmark: Handed['unmark'] | undefined;
};

export type Claims = Pick<Naming, 'book' | 'holds'>;

type Found = {
    readonly guests: readonly Guest[];
    readonly record: ImageRecord | undefined;
    readonly recorded: boolean;
};

export function folded(name: string): string {
    return name.trim().toLowerCase().normalize('NFC');
}

// value: whether a name is one this build fetches.
export function fixed(name: string): boolean {
    return fetched.some((one) => one.name === name);
}

// invariant: a record no program can read still claims the name it is kept under.
export async function foundAt(context: Context, at: Naming, name: string): Promise<Found> {
    const all = await at.opened.guests(context);
    const guests = all.filter((one) => folded(one.name) === name);
    let recorded = true;
    let record: ImageRecord | undefined;
    await attempt(
        (async () => {
            [record, recorded] = await at.book.get(context, name);
        })(),
    );
    return { guests, record, recorded };
}

// value: what stands under a name, and whether it is the guest whose identity was kept.
export type Sight = { readonly guest?: Guest; readonly proof: 'absent' | Proof };

// invariant: an identity that cannot be read proves nothing, neither that the guest is Spwn's nor that it is another's.
export async function sight(
    context: Context,
    opened: Hypervisor,
    name: string,
    kept: string,
): Promise<Sight> {
    const all = await opened.guests(context);
    const [guest, other] = all.filter((one) => folded(one.name) === name);
    if (guest === undefined) {
        return { proof: 'absent' };
    }
    if (other !== undefined || guest.name !== name) {
        return { guest, proof: 'unproved' };
    }
    return { guest, proof: provedBy(kept, await identityOf(opened, context, name)) };
}

// value: a guest removed by its name, and by its identity too when one is said.
export async function removed(
    context: Context,
    at: Naming,
    name: string,
    identity?: string,
): Promise<void> {
    const thrown = await attempt(
        at.opened.delete(context, name, identity === '' ? undefined : identity),
    );
    if (thrown !== undefined) {
        throw refused(name, thrown);
    }
}
