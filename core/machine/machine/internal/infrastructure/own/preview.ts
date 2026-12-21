import type { Plan } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { lowSpace, noMachine } from '../../../contract/modes.ts';
import { configFile, deviceFile, includedFile, knownFile } from '../../application/ssh.ts';
import { disk, imageNamed, macOS } from '../../domain/machine.ts';
import type { Order } from '../../domain/machine.ts';
import { nat } from '../../domain/network.ts';
import { available } from './available.ts';
import type { Host } from './host.ts';
import { lockedFor } from './lockdown.ts';
import { networkFor } from './locked.ts';
import { verified } from './record.ts';
import { shares } from './shares.ts';

export async function bootOf(context: Context, host: Host, name: string) {
    const [kept] = await host.book.get(context, name);
    if (!kept) {
        throw noMachine.of(name);
    }
    verified(kept);
    const locked = await lockedFor(context, name, kept.image, host.locks);
    const shared = await shares(context, host, kept.mounts ?? []);
    return { kept, locked, shared };
}

export async function previewStart(context: Context, host: Host, name: string): Promise<Plan> {
    const { kept, locked, shared } = await bootOf(context, host, name);
    const bridge = locked && kept.network !== nat;
    const steps = [`Boot ${kept.name} (${name}) behind this Mac`, `Verify the host key of ${name}`];
    const writes = [
        `vms/vms/${name}`,
        `consoles/${name}`,
        `boots/${name}`,
        `machine.machines/${name}`,
    ];
    if (locked) {
        writes.push(`pending-boots/${name}`);
        steps.push('Prove device login before disabling the base password');
        if (bridge || shared.shares.length > 0) {
            steps.push(
                bridge
                    ? 'Stop and restart on the bridged network'
                    : 'Stop and restart with shares behind this Mac',
            );
        }
    }
    for (const share of shared.shares) {
        steps.push(`Share ${share.folder} as ${share.tag} with write access`);
    }
    if (host.ssh && (kept.host_key ?? '') === '') {
        writes.push(
            '~/.ssh/config',
            ...[configFile, deviceFile, includedFile, knownFile].map(
                (path) => `${host.ssh?.path}/${path}`,
            ),
        );
    }
    return { steps, writes };
}

function sizing(order: Order, capacity: number): string {
    const memory = order.size.memory ? `${order.size.memory} MiB` : 'image memory';
    const diskSize = capacity ? `${capacity} GiB` : 'image disk';
    return `Use ${order.size.cpus || 'image'} CPUs, ${memory}, ${diskSize}`;
}

export async function previewCreate(context: Context, host: Host, order: Order) {
    imageNamed(order.image);
    await networkFor(context, order, host.locks);
    const shared = await shares(context, host, order.mounts);
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    const id = await available(context, host, guests, order);
    const source = guests.find((guest) => guest.name === order.image);
    const steps: string[] = [];
    const writes = [`machine.machines/${id}`, `vms/vms/${id}`];
    let capacity = order.size.disk;
    if (source) {
        const locked = await host.locks?.(context, order.image, 'create');
        capacity =
            disk(order.name, locked === true ? macOS : '', source.disk, capacity) || source.disk;
        const reason = await host.pressure?.(context, capacity);
        if (reason !== undefined && reason !== '') {
            throw lowSpace.of(reason);
        }
    } else {
        steps.push(`Obtain ${order.image} and check its login policy and disk size`);
        writes.push(`vms/vms/${order.image}`, `machine.images/${order.image}`);
    }
    if (host.locks) {
        steps.push('Require this Mac’s device key before claiming the name');
    }
    steps.push(
        `Clone ${order.image} as ${order.name} (${id}), ${order.ephemeral ? 'throwaway' : 'kept'}, network ${order.network}`,
        sizing(order, capacity),
    );
    for (const share of shared.shares) {
        steps.push(`Share ${share.folder} as ${share.tag} on start`);
    }
    return { id, steps, writes };
}
