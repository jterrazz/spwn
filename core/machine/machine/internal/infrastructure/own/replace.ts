import type { Runner } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { crowded, hostFailed, noImage, noMachine, twoMacs } from '../../../contract/modes.ts';
import type { Machine } from '../../domain/machine.ts';
import { free, holding } from '../../domain/name.ts';
import type { Networking } from '../../domain/network.ts';
import { bridged, nat } from '../../domain/network.ts';
import type { Host } from './host.ts';
import { lockedFor } from './lockdown.ts';
import { building, unread, written } from './record.ts';
import type { Record } from './record.ts';
import { permitted, Verification } from './renewal.ts';
import { withoutCancel, words } from './said.ts';
import type { At } from './said.ts';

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
    if (!one || building(one) || one.system === unread) {
        throw noMachine.of(id);
    }
    return one;
}

async function vacant(context: Context, host: Host, base: string): Promise<string> {
    if (!host.imageNames) {
        throw new Error('cannot reserve image names');
    }
    const images = await host.imageNames(context);
    const [rows, damaged] = await host.book.list(context);
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    return free(
        base,
        holding(
            rows.map((row) => row.document),
            [...guests.map((g) => g.name), ...images, ...damaged, ...rows.map((row) => row.key)],
        ),
    );
}

async function replacement(
    context: Context,
    host: Host,
    old: Record,
    asked: Replacement,
): Promise<{ fresh: string; network: Networking }> {
    const { image, machine } = asked;
    if ((await host.made(context, image)) || (await host.holds?.(context, image)) !== true) {
        throw noImage.of(image);
    }
    const locked = await lockedFor(context, old.id, old.image, host.locks);
    const network = locked && old.network !== nat ? bridged : nat;
    const name = await vacant(context, host, 'rebuild-new');
    const { cpus, memory } = await host.sized(context, old.id);
    const fresh = await host.create(context, {
        id: name,
        name,
        image,
        network,
        mounts: old.mounts ?? [],
        ephemeral: false,
        size: { cpus: cpus ?? 0, memory: memory ?? 0, disk: machine.disk ?? 0 },
    });
    return { fresh, network };
}

type Disks = { original: string; replacement: string };

async function observed(context: Context, { opened }: At): Promise<Set<string> | undefined> {
    try {
        const guests = await opened.guests(withoutCancel(context));
        return new Set(guests.map((guest) => guest.name));
    } catch {
        return undefined;
    }
}

// invariant: the disk can move before its console fails. Only an unambiguous observation settles which name it holds.
async function move(context: Context, to: At, disks: Disks, which: keyof Disks): Promise<void> {
    const from = disks[which];
    try {
        await to.opened.rename(context, from, to.name);
        disks[which] = to.name;
    } catch (error) {
        const names = await observed(context, to);
        if (!names || names.has(from) === names.has(to.name)) {
            disks[which] = `uncertain (${from} or ${to.name})`;
        } else if (names.has(to.name)) {
            disks[which] = to.name;
        }
        throw error;
    }
}

async function remove(context: Context, host: Host, at: At, disks: Disks): Promise<void> {
    const { name, opened } = at;
    try {
        await opened.delete(context, name);
    } catch (error) {
        const names = await observed(context, at);
        if (!names) {
            disks.original = `uncertain (${name} or removed)`;
            throw error;
        }
        if (names.has(name)) {
            throw error;
        }
        host.forget?.warn?.('Original disk removed', `${name}: ${words(error)}`);
    }
}

// invariant: once the original is gone, housekeeping failures are warnings. A mark that cannot be restored leaves the replacement kept.
async function committed(
    context: Context,
    host: Host,
    spare: string,
    given: { machine: Machine; current: Record },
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
        try {
            await host.book.put(context, current.id, written({ ...current, ephemeral: true }));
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
    const opened = await host.open(context);
    const progress = progressOf(context);
    permitted(context, old);
    const check = new Verification(old);
    const boot = check.boot(context);
    const { fresh, network } = await replacement(boot, host, old, asked);
    const disks = { original: id, replacement: fresh };
    try {
        if (old.ephemeral === true) {
            await host.retain(context, id);
        }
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
        await move(context, { opened, name: spare }, disks, 'original');
        const switched = {
            ...old,
            image: made.image,
            operation: check.operation,
            network,
            system: made.system,
            host_key: '',
            ephemeral: false,
        };
        await host.book.put(context, id, written(switched));
        await host.spell(context);
        await move(context, { opened, name: id }, disks, 'replacement');
        await host.book.delete(context, fresh);
        progress.step('Boot and verify the replacement');
        await activate(boot);
        const current = await verified(boot, host, old);
        progress.step('Remove the original disk');
        await remove(context, host, { opened, name: spare }, disks);
        return await committed(withoutCancel(context), host, spare, { machine, current });
    } catch (error) {
        const mode = held(error)?.mode;
        const failure = mode === twoMacs || mode === crowded ? mode : hostFailed;
        throw failure.because(
            `${name}: original ${disks.original}, replacement ${disks.replacement}`,
            error,
        );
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
