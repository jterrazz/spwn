import { createHash } from 'node:crypto';
import { join } from 'node:path';

import type { Carried, Described, Door, Kernel } from '../../../contract/kernel.ts';
import { stayed, written } from './written.ts';

// invariant: the door is loaded from a file this process wrote, never from one it finds. The system's temporary folder
// is not this program's alone: Bun writes an embedded addon there and loads a file of the same name and size it finds,
// without reading its bytes. So the bytes the program carries are held to the digest its build fixed, then written,
// under a name no one could guess, into a folder of the state folder it is given that this user alone may enter, and
// made there only if no file holds that name. The state folder and that folder are judged on every start, before
// anything is made in either: each is this user's alone at 0700, or the start is refused with nothing written.

// value: where the door is put to be loaded: the file written, or the sentence that says why it is not.
export type Placed = { readonly fd: number; readonly path: string } | { readonly refused: string };

// value: the door, or the sentence that says why this program may not load it.
export type Opened = { readonly door: Door } | { readonly refused: string };

const held = 'door';

async function described(kernel: Kernel, path: string): Promise<Described | string> {
    const told = await kernel.boot.lstat(path);
    return 'errno' in told
        ? `refused: the door is loaded from a folder of this user's alone, and ${path} cannot be read: ${kernel.named(told.errno)}`
        : told.value;
}

// invariant: a folder is this user's alone when it is a folder, not a link to one, owned by the user this process runs
// as, and nobody else may write in it; the door's own folder may not even be read or entered by anyone else.
async function judged(
    kernel: Kernel,
    path: string,
    alone: (permissions: number) => boolean,
    repair = '',
): Promise<string | undefined> {
    const stat = await described(kernel, path);
    if (typeof stat === 'string') {
        return stat;
    }
    const user = kernel.self.uid;
    const permissions = stat.mode % 0o1000;
    const said = (what: string): string =>
        `refused: the door is loaded from a folder of this user's alone, and ${path} is ${what}`;
    if (stat.kind === 'link') {
        return said('a link');
    }
    if (stat.kind !== 'folder') {
        return said('no folder');
    }
    if (stat.uid !== user) {
        return said(
            `owned by user ${String(stat.uid)}, and this program runs as user ${String(user)}`,
        );
    }
    return alone(permissions)
        ? undefined
        : said(`open to others, mode ${permissions.toString(8).padStart(4, '0')}${repair}`);
}

const sealed = (permissions: number): boolean => permissions === 0o700;

async function made(kernel: Kernel, folder: string): Promise<string | undefined> {
    const told = await kernel.boot.mkdir(folder, 0o700);
    const why = 'errno' in told ? kernel.named(told.errno) : undefined;
    if (why === 'EEXIST') {
        return undefined;
    }
    const sealedTold = why === undefined ? await kernel.boot.chmod(folder, 0o700) : told;
    return 'errno' in sealedTold
        ? `refused: the door's folder ${folder} could not be made: ${kernel.named(sealedTold.errno)}`
        : undefined;
}

async function removed(kernel: Kernel, path: string): Promise<string | undefined> {
    const why = await stayed(kernel, path);
    return why === undefined ? undefined : `refused: ${path} could not be taken away: ${why}`;
}

// value: how long a door may sit in its folder before it is a leftover. A door lives milliseconds between its write
// and its unlink; a door younger than this may be another start's, being loaded.
const lifetime = 60_000;

// value: whether a door at this path was last written over a minute from now, before or after (a time ahead is a clock
// set back, or a time planted), or the sentence that says why it cannot be told. A door gone meanwhile is not old:
// another start took it away.
async function aged(kernel: Kernel, path: string, now: number): Promise<boolean | string> {
    const told = await kernel.boot.lstat(path);
    if ('errno' in told) {
        return kernel.named(told.errno) === 'ENOENT'
            ? false
            : `refused: ${path} cannot be read: ${kernel.named(told.errno)}`;
    }
    return Math.abs(now - told.value.mtime) > lifetime;
}

// invariant: a door left in its folder over a minute ago, by a start that did not end or by anyone, is taken away
// before a door is written. A younger door is spared: two starts in one state folder each load their own door, and
// one start's sweep never takes away a door the other has written and not yet loaded.
async function swept(kernel: Kernel, folder: string, now: number): Promise<string | undefined> {
    const told = await kernel.boot.readdir(folder);
    if ('errno' in told) {
        return `refused: the door's folder ${folder} cannot be listed: ${kernel.named(told.errno)}`;
    }
    for (const name of told.value.filter((each) => each.startsWith(`${held}-`))) {
        const path = join(folder, name);
        const old = await aged(kernel, path, now);
        const refused =
            typeof old === 'string' ? old : old ? await removed(kernel, path) : undefined;
        if (refused !== undefined) {
            return refused;
        }
    }
    return undefined;
}

function hex(bytes: Uint8Array): string {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: the door's bytes written into the folder `door` of the state folder, after they matched the digest its
// build fixed; or why not, in a sentence. Nothing is written when the bytes or a folder are refused. `now` is the
// instant a leftover's age is measured from, in milliseconds since the epoch.
export async function placed(
    kernel: Kernel,
    state: string,
    door: Carried,
    now: number = kernel.clock.now(),
): Promise<Placed> {
    const { bytes, digest } = door;
    const sum = createHash('sha256').update(bytes).digest('hex');
    if (sum !== digest.trim()) {
        return {
            refused: `refused: the door this program carries is not the one its build made: its sha256 is ${sum}, and the build fixed ${digest.trim()}`,
        };
    }
    const folder = join(state, held);
    const path = join(folder, `door-${hex(kernel.random(16))}`);
    const refused =
        (await judged(kernel, state, sealed)) ??
        (await made(kernel, folder)) ??
        (await judged(
            kernel,
            folder,
            sealed,
            `: \`chmod 700 ${folder}\` makes it this user's alone`,
        )) ??
        (await swept(kernel, folder, now));
    if (refused !== undefined) {
        return { refused };
    }
    const fd = await written(kernel, path, bytes);
    return typeof fd === 'number' ? { fd, path } : { refused: fd };
}

// invariant: the file the door is loaded from is gone once the system has loaded it, whether it loaded or not, and a
// door that is not whole, a verb or a number missing, is refused. What is at the door's name when it is loaded is the
// file this program wrote, which the kernel compares right before it loads it.
export async function loaded(
    kernel: Kernel,
    where: { readonly fd: number; readonly path: string },
): Promise<Opened> {
    const { fd, path } = where;
    const told = await kernel.boot.load(fd, path);
    await kernel.boot.close(fd);
    const why = await stayed(kernel, path);
    if ('errno' in told) {
        return { refused: `refused: ${path} cannot be read: ${kernel.named(told.errno)}` };
    }
    if ('moved' in told) {
        return { refused: `refused: ${path} is no longer the door this program wrote` };
    }
    if ('unloaded' in told) {
        return { refused: 'refused: the door of the system did not load' };
    }
    if (why !== undefined) {
        return {
            refused: `refused: the door was loaded, and ${path} could not be taken away: ${why}`,
        };
    }
    return 'partial' in told
        ? { refused: 'refused: the door of the system did not load whole' }
        : { door: told.door };
}

async function carriedBy(kernel: Kernel): Promise<Carried | { readonly refused: string }> {
    const carried = await kernel.boot.carried();
    return 'errno' in carried
        ? {
              refused: `refused: the door this program carries cannot be read: ${kernel.named(carried.errno)}`,
          }
        : carried.value;
}

// value: the door this program carries, loaded from the folder `door` of the state folder it is given.
export async function opened(kernel: Kernel, state: string): Promise<Opened> {
    const carried = await carriedBy(kernel);
    if ('refused' in carried) {
        return carried;
    }
    const where = await placed(kernel, state, carried);
    return 'path' in where ? await loaded(kernel, where) : where;
}

// invariant: a reader with no engine writes nothing in the home (plan amendment 123 (a)): the door it loads is written
// into a folder it makes for that one load under the system's temporary folder, outside the home, at 0700 under a name
// no one could guess and only where no name is, judged as the state folder is judged, and that folder is taken away by
// the door it loaded before the door is handed. A door that does not load leaves that folder empty, outside the home,
// as no verb but the door's takes a folder away. Its links followed once, the temporary folder is named from the root.
export async function borrowed(kernel: Kernel, temporary: string): Promise<Opened> {
    const carried = await carriedBy(kernel);
    if ('refused' in carried) {
        return carried;
    }
    const resolved = await kernel.boot.realpath(temporary);
    if ('errno' in resolved) {
        return {
            refused: `refused: the temporary folder ${temporary} cannot be read: ${kernel.named(resolved.errno)}`,
        };
    }
    const root = resolved.value;
    const name = `spwn-${hex(kernel.random(16))}`;
    const folder = join(root, name);
    const made = await kernel.boot.mkdir(folder, 0o700);
    if ('errno' in made) {
        return {
            refused: `refused: the door's folder ${folder} could not be made: ${kernel.named(made.errno)}`,
        };
    }
    const where = await placed(kernel, folder, carried);
    const told = 'path' in where ? await loaded(kernel, where) : where;
    if ('refused' in told) {
        return told;
    }
    const gone = await cleared(kernel, told.door, root, [join(name, held), name]);
    return gone === undefined
        ? told
        : { refused: `refused: the door's folder ${folder} could not be taken away: ${gone}` };
}

async function cleared(
    kernel: Kernel,
    door: Door,
    root: string,
    names: readonly string[],
): Promise<string | undefined> {
    const parent = await kernel.boot.openFolder(root);
    if ('errno' in parent) {
        return kernel.named(parent.errno);
    }
    try {
        for (const each of names) {
            const told = await door.unlinkat(parent.value, each, door.constants.AT_REMOVEDIR);
            if ('errno' in told) {
                return kernel.named(told.errno);
            }
        }
        return undefined;
    } finally {
        await kernel.boot.close(parent.value);
    }
}
