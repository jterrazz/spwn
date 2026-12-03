import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest, Made, System } from '../../../contract/hypervisor.ts';

// invariant: a guest is a local machine of the folder `tart` lists; an image it cached from a registry is no guest.
export function listed(output: string): readonly Guest[] {
    let parsed: unknown;
    try {
        parsed = JSON.parse(output);
    } catch (error) {
        throw new Error(`tart list: ${error instanceof Error ? error.message : ''}`, {
            cause: error,
        });
    }
    if (!Array.isArray(parsed)) {
        throw new TypeError('tart list: not a list of machines');
    }
    return parsed
        .filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null)
        .filter((one) => one.Source === 'local')
        .map((one) => ({
            disk: typeof one.Disk === 'number' ? one.Disk : 0,
            name: typeof one.Name === 'string' ? one.Name : '',
            running: one.Running === true,
        }))
        .toSorted((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// value: the folder `tart` keeps one folder per guest in, inside the folder of machines it is told, and how much of a
// guest's configuration is read.
const kept = 'vms';
const configBound = 64 * 1024;

// value: the systems `tart` writes in a guest's configuration, by the word it writes.
const systems: Readonly<Record<string, System>> = { darwin: 'macos', linux: 'linux' };

async function written(context: Context, files: Files, name: string): Promise<unknown> {
    try {
        const read = await files.read(
            context,
            `${machines}/${kept}/${name}/config.json`,
            configBound,
        );
        const parsed: unknown = JSON.parse(new TextDecoder().decode(read.bytes));
        return parsed;
    } catch (error) {
        throw new Error(`tart clone ${name}: ${error instanceof Error ? error.message : ''}`, {
            cause: error,
        });
    }
}

// invariant: a guest's system is read from the configuration `tart` wrote for it in the engine's own folder of guests,
// `vms/<name>/config.json` inside the folder of machines; a system that cannot be read, or one this build does not
// run, is a failure, never a guess.
export async function systemOf(
    context: Context,
    files: Files | undefined,
    name: string,
): Promise<Made> {
    if (files === undefined) {
        throw new Error(`tart clone ${name}: no folder of data to read its system in`);
    }
    const config = await written(context, files, name);
    const os: unknown =
        typeof config === 'object' && config !== null ? Reflect.get(config, 'os') : undefined;
    const system = typeof os === 'string' && Object.hasOwn(systems, os) ? systems[os] : undefined;
    if (system === undefined) {
        throw new Error(
            `tart clone ${name}: a system ${JSON.stringify(typeof os === 'string' ? os : '')} this build does not run`,
        );
    }
    return { system };
}
