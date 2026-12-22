import { dirname } from 'node:path';

import type { Described, Door, Kernel } from '../../../contract/kernel.ts';
import { judged, opened, trusted } from './held.ts';

// invariant: the folder of the machines lies in the folder of the program's data, which is judged from the home down as
// the folder of the state is; both are the user's alone at 0700, the machines' opened through the data's descriptor with
// no link followed, so no machine is ever run in a folder that is not this engine's own.

function linked(name: string): string {
    return `${name} is a link, or no folder`;
}

function foreign(name: string): string {
    return `${name} is not yours alone with mode 0700`;
}

function alone(uid: number, stat: Described): boolean {
    return stat.kind === 'folder' && stat.uid === uid && stat.mode % 0o1_0000 === 0o700;
}

// value: what stands at each path, read with no link followed, until one is missing: a missing folder on the way
// answers nothing, since nothing below it stands, and a missing last path ends the list, as a path under what is no
// folder does, which the judge then names; any other path that cannot be read is the sentence that refuses.
async function standing(
    kernel: Kernel,
    paths: readonly string[],
    last: string,
): Promise<readonly (readonly [string, Described])[] | string | undefined> {
    const read: (readonly [string, Described])[] = [];
    for (const at of paths) {
        const told = await kernel.boot.lstat(at);
        if ('value' in told) {
            read.push([at, told.value]);
        } else if (kernel.named(told.errno) === 'ENOENT') {
            return at === last ? read : undefined;
        } else if (kernel.named(told.errno) === 'ENOTDIR' && read.length > 0) {
            return read;
        } else {
            return `${at} cannot be read: ${kernel.named(told.errno)}`;
        }
    }
    return read;
}

// value: the folders from the home down to the folder of the data, the home first; none when it is not under it.
function below(data: string, home: string): readonly string[] | undefined {
    if (home === '' || !home.startsWith('/') || !data.startsWith(`${home}/`)) {
        return undefined;
    }
    const steps: string[] = [];
    for (let at = data; at !== home; at = dirname(at)) {
        steps.unshift(at);
    }
    return [home, ...steps];
}

// value: nothing when every folder from the home to the folder of the machines that stands is the engine's own, a
// folder not made yet being no refusal; else the sentence that refuses the start. It reads and makes nothing, so a
// start it refuses has touched nothing.
export async function looked(
    kernel: Kernel,
    where: { readonly data: string; readonly home: string; readonly name: string },
): Promise<string | undefined> {
    const { data, home, name } = where;
    const steps = below(data, home);
    if (steps === undefined) {
        return `the engine's data is held in its home, and ${data} is not under ${home}`;
    }
    const inside = `${data}/${name}`;
    const read = await standing(kernel, [...steps, inside], inside);
    if (read === undefined || typeof read === 'string') {
        return read;
    }
    for (const [at, stat] of read) {
        if (at === data) {
            const folder = await opened(kernel, data);
            if (typeof folder === 'string') {
                return folder;
            }
            await kernel.boot.close(folder);
        } else if (at === inside) {
            if (stat.kind !== 'folder') {
                return linked(name);
            }
            return alone(kernel.self.uid, stat) ? undefined : foreign(name);
        } else {
            const refused = judged(kernel.self.uid, at, stat);
            if (refused !== undefined) {
                return refused;
            }
        }
    }
    return undefined;
}

// value: nothing once the folder of the data is made and judged as the folder of the state is, and the folder of the
// machines is made 0700 in it through its descriptor, then opened through it with no link followed and found the user's
// alone at 0700; else the sentence that refuses the engine before it takes a call.
export async function housed(
    kernel: Kernel,
    door: Door,
    where: { readonly data: string; readonly home: string; readonly name: string },
): Promise<string | undefined> {
    const { data, home, name } = where;
    const refused = await trusted(kernel, data, home);
    if (refused !== undefined) {
        return refused;
    }
    const folder = await opened(kernel, data);
    if (typeof folder === 'string') {
        return folder;
    }
    try {
        const { constants: numbers } = door;
        const made = await door.mkdirat(folder, name, 0o700);
        if ('errno' in made && made.errno !== numbers.EEXIST) {
            return `${name} could not be made: ${kernel.named(made.errno)}`;
        }
        const told = await door.openat(
            folder,
            name,
            numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW,
            0,
        );
        if ('errno' in told) {
            return told.errno === numbers.ELOOP || told.errno === numbers.ENOTDIR
                ? linked(name)
                : `${name} cannot be opened: ${kernel.named(told.errno)}`;
        }
        const stat = await kernel.boot.fstat(told.value);
        await door.close(told.value);
        return 'value' in stat && alone(kernel.self.uid, stat.value) ? undefined : foreign(name);
    } finally {
        await kernel.boot.close(folder);
    }
}
