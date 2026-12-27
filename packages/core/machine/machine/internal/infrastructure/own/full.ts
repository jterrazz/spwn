import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Marker } from '../../../../hypervisor/contract/hypervisor.ts';
import { script } from './closing.ts';
import { unlockedStill } from './notes.ts';
import type { Unwritable } from './notes.ts';
import { roomy } from './roomy.ts';
import type { Window } from './window.ts';

// value: whether the disk of a guest takes what is written, asked of it by writing more than a closing does. Exit 4 when
// it has no room left, 5 when it is read-only, and 0 for all the rest, which blames nothing on it.
export const writable: Admin = script(
    'see whether its disk still takes what is written',
    `${roomy.trim()}\nroomy\n`,
);

const exits = new Map<number, Unwritable>([
    [4, 'full'],
    [5, 'read-only'],
]);

// value: why nothing can be written in a guest, by its own disk; nothing when it can be, or when it does not say.
export async function unwritable(
    context: Context,
    authorized: Authorized,
): Promise<undefined | Unwritable> {
    const seen = await authorized.run(context, writable.command).catch(() => undefined);
    context.signal.throwIfAborted();
    return seen === undefined ? undefined : exits.get(seen.exit);
}

// invariant: a lockdown that could not be written, as the disk of its guest is full or read-only, never takes a machine
// from its owner: it stays where it runs, behind the Mac and with none of its folders, it is never proved locked down,
// so it never reaches the network, and its owner is told why. Its next start asks the whole again. Any other failure is
// thrown as it was.
export async function staying<T>(
    context: Context,
    authorized: Authorized,
    given: { readonly guest: string; readonly onNetwork: Pick<Window, 'stays'> },
    act: () => Promise<T>,
): Promise<Marker | T> {
    try {
        return await act();
    } catch (error) {
        context.signal.throwIfAborted();
        const why = await unwritable(context, authorized);
        if (why === undefined) {
            throw error;
        }
        given.onNetwork.stays(given.guest, unlockedStill(given.guest, why));
        return { read: false, stays: true };
    }
}
