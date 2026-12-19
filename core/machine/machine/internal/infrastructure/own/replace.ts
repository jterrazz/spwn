import type { Runner } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { crowded, hostFailed, noImage, noMachine, twoMacs } from '../../../contract/modes.ts';
import type { Machine } from '../../domain/machine.ts';
import { folded, free, holding } from '../../domain/name.ts';
import type { Networking } from '../../domain/network.ts';
import { bridged, nat } from '../../domain/network.ts';
import { Disks } from './disks.ts';
import type { Host } from './host.ts';
import { lockedFor } from './lockdown.ts';
import { building, unread, written } from './record.ts';
import type { Record } from './record.ts';
import { permitted, Verification } from './renewal.ts';
import { withoutCancel, words } from './said.ts';

export type Volume = { readonly path: string; readonly runner: Runner };

export function available(host: Host): (context: Context) => Promise<number> {
    return async (context) => {
        const { volume } = host;
        if (!volume) {
            throw new Error('no data volume');
        }
        const { exit, output } = await volume.runner.run(context, {
            program: '/bin/df',
            args: ['-Pk', volume.path],
        });
        const bytes = output.trim().split('\n').at(-1)?.trim().split(/\s+/u)[3] ?? '';
        if (exit !== 0 || !/^\d+$/u.test(bytes)) {
            throw new Error('cannot read available disk space');
        }
        return Number(bytes) * 1024;
    };
}

type Replacement = { machine: Machine; image: string; activate: (boot: Context) => Promise<void> };

async function record(context: Context, host: Host, id: string): Promise<Record> {
    const [one] = await host.book.get(context, id);
    if (!one || one.id !== id || building(one) || one.system === unread) {
        throw noMachine.of(id);
    }
    return one;
}

async function vacant(context: Context, host: Host, id: string) {
    if (!host.imageNames) {
        throw new Error('cannot reserve image names');
    }
    const images = await host.imageNames(context);
    if (images.map(folded).includes(id)) {
        throw hostFailed.of(`${id}: an image also claims this name`);
    }
    const [rows, damaged] = await host.book.list(context);
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    const taken = holding(
        rows.map((row) => row.document),
        [...guests.map((g) => g.name), ...images, ...damaged, ...rows.map((row) => row.key)].map(
            folded,
        ),
    );
    return { fresh: free('rebuild-new', taken), spare: free('rebuild-old', taken) };
}

async function orderOf(context: Context, host: Host, old: Record, asked: Replacement) {
    const { image, machine } = asked;
    const guest = await host.holds?.(context, image);
    if (
        guest === undefined ||
        guest === '' ||
        (await host.made(context, image)) ||
        guest === old.guest
    ) {
        throw noImage.of(image);
    }
    const locked = await lockedFor(context, old.id, old.image, host.locks);
    const network: Networking = locked && old.network !== nat ? bridged : nat;
    const { fresh, spare } = await vacant(context, host, old.id);
    const { cpus, memory } = await host.sized(context, old.id);
    const disks = new Disks(host, await host.open(context), old, { name: image, guest, fresh });
    await disks.prove(context, 'original', machine.state === 'running');
    const check = new Verification(old, disks);
    const order = {
        id: fresh,
        name: fresh,
        image,
        network,
        mounts: old.mounts ?? [],
        ephemeral: false,
        size: { cpus: cpus ?? 0, memory: memory ?? 0, disk: machine.disk ?? 0 },
    };
    return { check, disks, order, spare };
}

// invariant: once the original is gone, housekeeping failures are warnings. A mark that cannot be restored leaves the replacement kept.
async function committed(
    context: Context,
    host: Host,
    spare: string,
    given: { machine: Machine; current: Record; disks: Disks },
): Promise<Machine> {
    const { machine, current } = given;
    await host.book.delete(context, spare).catch(() => {
        host.forget?.warn?.(
            'Original disk removed',
            `The unused record ${spare} could not be removed.`,
        );
    });
    await host.led(context).catch((error: unknown) => {
        host.forget?.warn?.('Original disk removed', words(error));
    });
    await host.spell(context).catch((error: unknown) => {
        host.forget?.warn?.('Original disk removed', words(error));
    });
    if (machine.ephemeral === true) {
        host.benches.started(current);
        try {
            const live = await given.disks.prove(
                context,
                'replacement',
                machine.state === 'running',
            );
            await host.book.put(context, current.id, written({ ...live, ephemeral: true }));
        } catch (error) {
            const stored = await record(context, host, current.id).catch(() => undefined);
            if (!stored || stored.ephemeral === true) {
                host.forget?.warn?.(
                    stored ? 'Throwaway mark restored' : 'Throwaway mark uncertain',
                    `${current.id}: ${words(error)}`,
                );
                return machine;
            }
            host.forget?.warn?.('Replacement kept', `${current.id}: ${words(error)}`);
            return { ...machine, ephemeral: false };
        }
    }
    return machine;
}

// invariant: the old disk stays under a kept name until boot, pinning and the requested power state have succeeded.
// The creation that owns the follow and its nightly hour stays at the original id. No failed switch deletes a guest.
async function replaced(context: Context, host: Host, asked: Replacement): Promise<Machine> {
    const { machine, activate } = asked;
    const { id, name } = machine;
    const old = await record(context, host, id);
    const progress = progressOf(context);
    permitted(context, old);
    const { check, disks, order, spare } = await orderOf(context, host, old, asked);
    const boot = check.boot(context);
    try {
        const fresh = await host.create(boot, order);
        const made = await disks.prove(context, 'replacement', false);
        if (fresh !== made.id || made.completed === undefined) {
            throw hostFailed.of(fresh);
        }
        await disks.prove(context, 'original', machine.state === 'running');
        if (old.ephemeral === true) {
            await host.retain(context, id);
        }
        progress.step('Switch disks');
        if (machine.state === 'running') {
            await host.stop(boot, id);
        }
        await host.book.put(
            context,
            spare,
            written({ ...old, id: spare, name: spare, ephemeral: false }),
        );
        await disks.move(context, 'original', spare);
        const switched = {
            ...made,
            id,
            name,
            made: old.made,
            network: order.network,
            operation: check.operation,
            host_key: '',
            ephemeral: false,
        };
        await host.book.put(context, id, written(switched));
        await host.spell(context);
        await disks.move(context, 'replacement', id);
        await host.book.delete(context, fresh);
        progress.step('Boot and verify the replacement');
        await activate(boot);
        await disks.pair(context, 'replacement', machine.state === 'running');
        const current = await verified(boot, host, old);
        progress.step('Remove the original disk');
        await disks.remove(context, machine.state === 'running', check.key);
        return await committed(withoutCancel(context), host, spare, { machine, current, disks });
    } catch (error) {
        if (!disks.attempted) {
            throw error;
        }
        const mode = held(error)?.mode;
        const failure = mode === twoMacs || mode === crowded ? mode : hostFailed;
        throw failure.because(await disks.locations(context), error);
    }
}

export function retain(host: Host): (context: Context, id: string) => Promise<void> {
    return async (context, id) => {
        await host.book.amend(context, id, (kept) => {
            if (!kept) {
                throw noMachine.of(id);
            }
            return written({ ...kept, ephemeral: false });
        });
    };
}

export function replace(
    host: Host,
): (
    context: Context,
    machine: Machine,
    image: string,
    activate: (boot: Context) => Promise<void>,
) => Promise<Machine> {
    return async (context, machine, image, activate) =>
        await replaced(context, host, { machine, image, activate });
}

async function verified(context: Context, host: Host, old: Record): Promise<Record> {
    const { id } = old;
    const staged = await record(context, host, id);
    const check = permitted(context, staged);
    if (!check || check.key === '' || check.key === old.host_key) {
        throw new Error('the replacement needs a new host key');
    }
    const current = { ...staged, operation: '', host_key: check.key };
    await host.book.put(context, id, written(current));
    return current;
}
