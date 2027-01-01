import type { Plan } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { noMachine } from '../../../contract/modes.ts';
import { configFile, deviceFile, includedFile, knownFile } from '../../application/ssh.ts';
import type { Order } from '../../domain/machine.ts';
import { nat } from '../../domain/network.ts';
import { available, capacityOf, diskOf } from './available.ts';
import { noteOf } from './boot.ts';
import type { Host } from './host.ts';
import { owing } from './hostkeys.ts';
import { imaged } from './imaged.ts';
import { networkFor } from './locked.ts';
import { verified } from './record.ts';
import { shares } from './shares.ts';

export async function checked(context: Context, host: Host, name: string) {
    const [kept] = await host.book.get(context, name);
    if (!kept) {
        throw noMachine.of(name);
    }
    verified(kept);
    return kept;
}

export async function previewStart(host: Host, context: Context, name: string): Promise<Plan> {
    const { kept, locked, shared } = await host.bootOf(context, name);
    const bridge = locked && kept.network !== nat;
    const owes = kept.host_key_due === true && owing(await host.open(context), kept);
    const steps = [
        `Boot ${kept.name} (${name}) behind this Mac`,
        ...(owes ? [`Have ${name} make its own host key`] : []),
        `Verify the host key of ${name}`,
    ];
    const writes = [
        `vms/vms/${name}`,
        `consoles/${name}`,
        `boots/${name}`,
        `machine.machines/${name}`,
    ];
    if (locked) {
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

export async function previewCreate(host: Host, context: Context, order: Order) {
    await imaged(context, host, order.image);
    await networkFor(context, order, host.locks);
    const shared = await shares(context, host, order.mounts);
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    const id = await available(context, host, guests, order);
    const source = guests.find((guest) => guest.name === order.image);
    await imaged(context, host, order.image, source !== undefined);
    const steps: string[] = [];
    const writes = [`machine.machines/${id}`, `vms/vms/${id}`];
    let capacity = order.size.disk;
    if (source) {
        capacity = await capacityOf(context, host, order, { source });
    } else {
        await diskOf(context, host, order, 0);
        steps.push(`Obtain ${order.image} and check its login policy and disk size`);
        writes.push(`vms/vms/${order.image}`, `machine.images/${order.image}`);
    }
    const note = await noteOf(context, host, order.image);
    if (note !== undefined) {
        steps.push(note);
    } else if (host.locks && opened.nativeGuests !== false) {
        steps.unshift('Require this Mac’s device key before claiming the name');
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
