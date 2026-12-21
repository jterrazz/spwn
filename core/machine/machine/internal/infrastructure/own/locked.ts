import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { badNetwork, hostFailed } from '../../../contract/modes.ts';
import type { Order } from '../../domain/machine.ts';
import { bridged, nat } from '../../domain/network.ts';
import { pinBehind } from './boot.ts';
import type { Booting } from './boot.ts';
import { lockdown } from './lockdown.ts';
import type { Locking } from './lockdown.ts';
import { refusedOnto } from './onto.ts';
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
// does; any other, one that says no network included, as every machine made before a network was asked, starts it
// onto the network and waits for it there.
export async function lockedStart(
    context: Context,
    host: Locked,
    at: At,
    given: { readonly kept: Record; readonly shared: Shared },
): Promise<void> {
    const onNetwork = given.kept.network !== nat;
    await at.opened
        .start(context, at.name, {
            lockdown: lockdown(host, at.opened),
            network: onNetwork ? 'bridged' : 'behind',
            shares: given.shared.shares,
        })
        .catch((error: unknown) => {
            throw refusedOnto(at.name, error);
        });
    host.onNetwork.opened(at.name, !onNetwork);
    await still(context, given.shared, at);
    if (!onNetwork) {
        await pinBehind(context, host, at);
    }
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

// invariant: resolve a usable public key before claiming the name or asking for a clone.
// The installation steps run only inside the guest, after its host key has been pinned.
export async function prepared(context: Context, host: Booting, image: string): Promise<void> {
    if (host.locks === undefined) {
        return;
    }
    try {
        if (!host.keys || !host.root) {
            throw new Error('device key installation is unavailable');
        }
        await host.keys.install(context, (await host.locks(context, image)) ? 'macos' : 'linux');
    } catch (error) {
        throw hostFailed.because(`${image}: a device key is required for a locked login`, error);
    }
}
