import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest, Made, Sized, System } from '../../../contract/hypervisor.ts';

// value: the bytes of a megabyte, as `tart` writes a guest's memory in bytes.
const megabyte = 1024 * 1024;

// value: `Size` as `tart` counts it, whole gigabytes of a thousand million bytes, in megabytes. Under one gigabyte it
// says zero, which is no measure.
function takenOf(size: unknown): Pick<Guest, 'taken'> {
    return typeof size === 'number' && size > 0
        ? { taken: Math.round((size * 1e9) / megabyte) }
        : {};
}

function rowsOf(output: string): readonly Record<string, unknown>[] {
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
    return parsed.filter(
        (one): one is Record<string, unknown> => typeof one === 'object' && one !== null,
    );
}

// value: the names of the images `tart` keeps from a registry, by digest and by tag.
export function cachedIn(output: string): readonly string[] {
    return rowsOf(output)
        .filter((one) => one.Source !== 'local')
        .map((one) => (typeof one.Name === 'string' ? one.Name : ''))
        .toSorted();
}

// invariant: a guest is a local machine of the folder `tart` lists; an image it cached from a registry is no guest.
export function listed(output: string): readonly Guest[] {
    return rowsOf(output)
        .filter((one) => one.Source === 'local')
        .map((one) => {
            if (typeof one.Running !== 'boolean') {
                throw new TypeError('tart list: unknown local guest state');
            }
            return {
                disk: typeof one.Disk === 'number' ? one.Disk : 0,
                name: typeof one.Name === 'string' ? one.Name : '',
                running: one.Running,
                ...takenOf(one.Size),
            };
        })
        .toSorted((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// value: the folder `tart` keeps one folder per guest in, inside the folder of machines it is told, and how much of a
// guest's configuration is read.
const kept = 'vms';
const configBound = 64 * 1024;

// value: the systems `tart` writes in a guest's configuration, by the word it writes.
const systems: Readonly<Record<string, System>> = { darwin: 'macos', linux: 'linux' };

// invariant: Tart holds a POSIX write lock on the config while running. The directory also changes on replacement. A
// stamp that cannot say who holds the lock says nothing of whether the guest runs, so it is none.
export async function stampOf(context: Context, files: Files | undefined, name: string) {
    const at = `${machines}/${kept}/${name}/config.json`;
    const stamp = await files?.fileStamp?.(context, at);
    const parts: unknown = JSON.parse(stamp ?? '[]');
    return Array.isArray(parts) && typeof parts.at(3) === 'number' ? stamp : undefined;
}

export async function takesOf(
    context: Context,
    files: Pick<Files, 'fileTakes'> | undefined,
    name: string,
): Promise<number | undefined> {
    return await takenBy(context, files, `${machines}/${kept}/${name}`);
}

export async function takenBy(
    context: Context,
    files: Pick<Files, 'fileTakes'> | undefined,
    folder: string,
): Promise<number | undefined> {
    const bytes = await files?.fileTakes?.(context, `${folder}/disk.img`).catch(() => undefined);
    return bytes === undefined ? undefined : Math.round(bytes / megabyte);
}

// invariant: a clone keeps the instant its file was made, to the nanosecond, whatever is written, resized or started
// since. So a guest whose disk was made at another instant than the image's shares nothing with it. One made at the
// very same instant without being its clone, or whose disk cannot be read, may share it, which only ever keeps the image.
export async function sharersOf(
    context: Context,
    files: Pick<Files, 'fileBorn'> | undefined,
    { folder, guests }: { readonly folder: string; readonly guests: readonly string[] },
): Promise<readonly string[] | undefined> {
    const bornIn = async (at: string) =>
        await files?.fileBorn?.(context, `${at}/disk.img`).catch(() => undefined);
    const image = await bornIn(folder);
    if (image === undefined) {
        return guests.length === 0 ? [] : undefined;
    }
    const sharers: string[] = [];
    for (const name of guests) {
        const born = await bornIn(`${machines}/${kept}/${name}`);
        if (born === undefined || born === image) {
            sharers.push(name);
        }
    }
    return sharers;
}

// value: whether a guest is a clone of what that folder keeps, by the instant their disks were made; none when either
// cannot be read.
export async function cloneOf(
    context: Context,
    files: Pick<Files, 'fileBorn'> | undefined,
    { folder, name }: { readonly folder: string; readonly name: string },
): Promise<boolean | undefined> {
    const bornIn = async (at: string) =>
        await files?.fileBorn?.(context, `${at}/disk.img`).catch(() => undefined);
    const from = await bornIn(folder);
    const born = await bornIn(`${machines}/${kept}/${name}`);
    return from === undefined || born === undefined ? undefined : from === born;
}

async function written(
    context: Context,
    files: Files,
    name: string,
    verb: string,
): Promise<unknown> {
    try {
        const read = await files.read(
            context,
            `${machines}/${kept}/${name}/config.json`,
            configBound,
        );
        const parsed: unknown = JSON.parse(new TextDecoder().decode(read.bytes));
        return parsed;
    } catch (error) {
        throw new Error(`tart ${verb} ${name}: ${error instanceof Error ? error.message : ''}`, {
            cause: error,
        });
    }
}

function counted(config: unknown, key: string): number | undefined {
    const value: unknown =
        typeof config === 'object' && config !== null ? Reflect.get(config, key) : undefined;
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        ? value
        : undefined;
}

// invariant: a guest's size is read at each asking from the configuration `tart` wrote for it, where its system is
// read, and kept nowhere: its processors, `cpuCount`, and its memory, `memorySize` in bytes, said in whole megabytes;
// each is left out when the configuration holds no whole number above zero for it, and a configuration that cannot be
// read is a failure, never a guess.
export async function sizeOf(
    context: Context,
    files: Files | undefined,
    name: string,
): Promise<Sized> {
    if (files === undefined) {
        throw new Error(`tart get ${name}: no folder of data to read its size in`);
    }
    const config = await written(context, files, name, 'get');
    const cpus = counted(config, 'cpuCount');
    const bytes = counted(config, 'memorySize');
    const memory = bytes === undefined ? 0 : Math.floor(bytes / megabyte);
    return {
        ...(cpus === undefined ? {} : { cpus }),
        ...(memory > 0 ? { memory } : {}),
    };
}

// invariant: a guest's hardware address is read at each asking from the configuration `tart` wrote for it, its
// `macAddress`, the one `tart set --random-mac` drew; a configuration that holds none is a failure, never a guess.
export async function hardwareOf(
    context: Context,
    files: Files | undefined,
    name: string,
): Promise<string> {
    if (files === undefined) {
        throw new Error(`tart get ${name}: no folder of data to read its hardware address in`);
    }
    const config = await written(context, files, name, 'get');
    const address: unknown =
        typeof config === 'object' && config !== null
            ? Reflect.get(config, 'macAddress')
            : undefined;
    if (typeof address !== 'string' || address === '') {
        throw new Error(`tart get ${name}: its configuration holds no hardware address`);
    }
    return address;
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
    const config = await written(context, files, name, 'clone');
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
