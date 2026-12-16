import type { Runner } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { crowded, hostFailed, noImage, noMachine, twoMacs } from '../../../contract/modes.ts';
import type { Machine } from '../../domain/machine.ts';
import { free, holding } from '../../domain/name.ts';
import type { Host } from './host.ts';
import { building, unread, written } from './record.ts';
import type { Record } from './record.ts';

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

type Replacement = { machine: Machine; image: string; activate: () => Promise<void> };

async function record(context: Context, host: Host, id: string): Promise<Record> {
    const [one] = await host.book.get(context, id);
    if (!one || building(one) || one.system === unread) {
        throw noMachine.of(id);
    }
    return one;
}

async function vacant(context: Context, host: Host, base: string): Promise<string> {
    const [rows] = await host.book.list(context);
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    return free(
        base,
        holding(
            rows.map((row) => row.document),
            guests.map((g) => g.name),
        ),
    );
}

async function replacement(
    context: Context,
    host: Host,
    old: Record,
    asked: Replacement,
): Promise<string> {
    const { image, machine } = asked;
    if (await host.made(context, image)) {
        throw noImage.of(image);
    }
    const name = await vacant(context, host, 'rebuild-new');
    const { cpus, memory } = await host.sized(context, old.id);
    return await host.create(context, {
        id: name,
        name,
        image,
        network: old.network ?? 'nat',
        mounts: old.mounts ?? [],
        ephemeral: false,
        size: { cpus: cpus ?? 0, memory: memory ?? 0, disk: machine.disk ?? 0 },
    });
}

// invariant: the old disk stays under a kept name until boot, pinning and the requested power state have succeeded.
// The creation that owns the follow and its nightly hour stays at the original id. No failed switch deletes a guest.
async function replaced(context: Context, host: Host, asked: Replacement): Promise<void> {
    const { machine, activate } = asked;
    const { id, name } = machine;
    const old = await record(context, host, id);
    const opened = await host.open(context);
    const progress = progressOf(context);
    const fresh = await replacement(context, host, old, asked);
    let original = id;
    let next = fresh;
    try {
        const made = await record(context, host, fresh);
        const spare = await vacant(context, host, 'rebuild-old');
        progress.step('Switch disks');
        if (machine.state === 'running') {
            await host.stop(context, id);
        }
        await host.book.put(
            context,
            spare,
            written({ ...old, id: spare, name: spare, ephemeral: false }),
        );
        await opened.rename(context, id, spare);
        original = spare;
        const switched = {
            ...old,
            image: made.image,
            system: made.system,
            host_key: '',
            ephemeral: false,
        };
        await host.book.put(context, id, written(switched));
        await opened.rename(context, fresh, id);
        next = id;
        await host.book.delete(context, fresh);
        progress.step('Boot and verify the replacement');
        await activate();
        await verified(context, host, old, spare);
        progress.step('Remove the original disk');
        await opened.delete(context, spare);
        await host.book.delete(context, spare).catch(() => {
            host.forget?.warn?.(
                'Original disk removed',
                `The unused record ${spare} could not be removed.`,
            );
        });
    } catch (error) {
        const mode = held(error)?.mode;
        const failure = mode === twoMacs || mode === crowded ? mode : hostFailed;
        throw failure.because(`${name}: original ${original}, replacement ${next}`, error);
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
    activate: () => Promise<void>,
) => Promise<void> {
    return async (context, machine, image, activate) => {
        await replaced(context, host, { machine, image, activate });
    };
}

async function verified(context: Context, host: Host, old: Record, spare: string): Promise<void> {
    const { id } = old;
    const current = await record(context, host, id);
    if (current.host_key === undefined || current.host_key === old.host_key) {
        throw new Error('the replacement needs a new host key');
    }
    await host.book.put(context, id, written({ ...current, ephemeral: old.ephemeral === true }));
    await host.book.put(
        context,
        spare,
        written({ ...old, id: spare, name: spare, ephemeral: false, host_key: '' }),
    );
    await host.spell(context);
}
