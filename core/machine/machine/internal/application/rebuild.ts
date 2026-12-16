import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Machine } from '../../contract/documents.ts';
import {
    badMachinefile,
    crowded,
    hostFailed,
    noImage,
    noMachine,
    twoMacs,
    unfollowed,
} from '../../contract/modes.ts';
import { defaultsOf, imageKey } from '../domain/defaults.ts';
import { imageNamed } from '../domain/machine.ts';
import { named } from '../domain/name.ts';
import { fits } from '../domain/rebuild.ts';
import type { Machinefiles } from './gateway/host.ts';
import type { Machines } from './machines.ts';
import { hosting, shown } from './shown.ts';

export async function retain(context: Context, machines: Machines, name: string): Promise<Machine> {
    const machine = await machines.machine(context, name);
    if (machine.state === 'not-made') {
        throw noMachine.of(name);
    }
    if (machine.ephemeral !== true) {
        return shown(machine);
    }
    if (!machines.host.retain) {
        throw hostFailed.of(name);
    }
    await hosting(name, machines.host.retain(context, machine.id));
    return shown({ ...machine, ephemeral: false });
}

async function source(
    context: Context,
    files: Machinefiles | undefined,
    id: string,
): Promise<string> {
    if (!files?.declared) {
        throw hostFailed.of(id);
    }
    const [file, , follows] = await files
        .declared(context, id, imageKey)
        .catch((error: unknown) => {
            throw badMachinefile.because(id, error);
        });
    if (!follows || file === '') {
        throw unfollowed.of(id);
    }
    try {
        const defaults = defaultsOf(await files.resolved(context, file));
        return imageNamed(defaults.image);
    } catch (error) {
        if (held(error)?.mode === noImage) {
            throw error;
        }
        throw badMachinefile.because(file, error);
    }
}

export async function rebuildFrom(
    context: Context,
    machines: Machines,
    files: Machinefiles | undefined,
    name: string,
): Promise<Machine> {
    const progress = progressOf(context);
    progress.step('Check the Machinefile and disk space');
    const machine = await machines.machine(context, named(name));
    if (machine.state === 'not-made') {
        throw noMachine.of(name);
    }
    const { host } = machines;
    const image = await source(context, files, machine.id);
    if (!host.available || !host.replace) {
        throw hostFailed.of(name);
    }
    fits(machine, await hosting(name, host.available(context)));
    progress.step('Make the replacement disk');
    try {
        const rebuilt = await host.replace(context, machine, image, async (boot) => {
            await machines.start(boot, { name: machine.id });
            if (machine.state === 'stopped') {
                await machines.stop(context, machine.id);
            }
        });
        return shown(rebuilt);
    } catch (error) {
        const mode = held(error)?.mode;
        if (mode === noImage || mode === crowded || mode === twoMacs || mode === hostFailed) {
            throw error;
        }
        throw hostFailed.because(name, error);
    }
}
