import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor, Network } from '../../../../hypervisor/contract/hypervisor.ts';
import { badNetwork } from '../../../contract/modes.ts';
import type { Order } from '../../domain/machine.ts';
import { bridged, nat } from '../../domain/network.ts';
import { pinBehind } from './boot.ts';
import type { Booting } from './boot.ts';
import { lockdown } from './lockdown.ts';
import type { Locking } from './lockdown.ts';
import { refusedOnto } from './onto.ts';
import { written } from './record.ts';
import type { Record } from './record.ts';
import type { At } from './said.ts';
import { still } from './shares.ts';
import type { Shared } from './shares.ts';
import type { Window } from './window.ts';

// value: what the start of a machine whose image declares a lockdown reads of its host: its records and keys, the port
// of root, and the window of the machines it booted onto the network.
export type Locked = Booting & Locking & { readonly onNetwork: Window };

// invariant: a machine whose image declares a lockdown is started handing the hypervisor its lockdown, which runs
// behind the Mac first at every start. A record that says nat keeps it behind the Mac, where its host key is read
// again over the hypervisor's channel once it runs, and its first dial waits within the window as one onto the network
// does. One whose lockdown ended by this Mac's key, under its pin, has no agent to print it: the dial that follows
// checks it. One whose lockdown could not be written stays behind the Mac, in the very run whose key was pinned. Any
// other, one that says no network included, as every machine made before a network was asked, starts it onto the
// network and waits for it there.
export async function lockedStart(
    context: Context,
    host: Locked,
    at: At,
    given: { readonly kept: Record; readonly shared: Shared },
): Promise<void> {
    const onNetwork = given.kept.network !== nat;
    host.onNetwork.closed(at.name);
    await at.opened
        .start(context, at.name, {
            lockdown: lockdown(host, at.opened, given.kept),
            network: onNetwork ? 'bridged' : 'behind',
            shares: given.shared.shares,
        })
        .catch((error: unknown) => {
            host.onNetwork.closed(at.name);
            throw refusedOnto(at.name, error);
        });
    const stays = host.onNetwork.isStaying(at.name);
    host.onNetwork.opened(at.name, !onNetwork || stays);
    await still(context, given.shared, at).catch((error: unknown) => {
        host.onNetwork.closed(at.name);
        throw error;
    });
    if (!onNetwork && !stays && !host.onNetwork.isSilent(at.name)) {
        await pinBehind(context, host, at, given.kept);
    }
}

// invariant: a machine made before its record kept the policy gets it at its first locked start since, while its image
// still says it.
export async function lockedHere(
    context: Context,
    book: Book<Record>,
    kept: Record,
): Promise<void> {
    if (kept.lockdown === undefined) {
        await book.amend(context, kept.id, (found) =>
            written({ ...(found ?? kept), lockdown: true }),
        );
    }
}

// invariant: a machine whose image declares no lockdown runs behind the Mac alone, booted once.
export async function behindStart(context: Context, at: At, shared: Shared): Promise<void> {
    const { shares } = shared;
    await at.opened
        .start(context, at.name, { lockdown: undefined, network: 'behind', shares })
        .catch((error: unknown) => {
            throw refusedOnto(at.name, error);
        });
}

// value: the network a machine runs on, by its record: behind the Mac when it says nat or when no lockdown is asked of
// it, on the network otherwise. A record that cannot say, its image no longer known, leaves it unknown.
export async function networkOf(
    context: Context,
    host: {
        readonly book: Book<Record>;
        readonly locks: ((context: Context, image: string) => Promise<boolean>) | undefined;
    },
    name: string,
): Promise<Network | undefined> {
    const [kept] = await host.book.get(context, name);
    if (kept === undefined) {
        return undefined;
    }
    if (kept.network !== undefined) {
        return kept.network === bridged ? 'bridged' : 'behind';
    }
    const locked =
        kept.lockdown ?? (await host.locks?.(context, kept.image).catch(() => undefined));
    if (locked === undefined) {
        return undefined;
    }
    return locked ? 'bridged' : 'behind';
}

// value: where a machine runs, asked first on the network its record says, or behind the Mac when its last start left it
// there; the hypervisor then looks on the other one.
export async function locatedAt(
    context: Context,
    host: Parameters<typeof networkOf>[1] & { readonly onNetwork: Window },
    opened: Pick<Hypervisor, 'located'>,
    name: string,
): Promise<string> {
    const on = host.onNetwork.isStaying(name) ? 'behind' : await networkOf(context, host, name);
    return await opened.located(context, name, on);
}

// invariant: a machine is asked bridged only from an image locked down before it reaches the network: such a machine
// alone is ever booted there, so any other is refused `machine.bad-network` before anything is written or made.
export async function networkFor(
    context: Context,
    order: Order,
    locks: ((context: Context, image: string) => Promise<boolean>) | undefined,
): Promise<void> {
    if (order.network === bridged && (await locks?.(context, order.image)) !== true) {
        throw badNetwork.of(
            `${order.network}: ${order.image} is not locked down before it reaches the network, so it only runs behind this Mac`,
        );
    }
}
