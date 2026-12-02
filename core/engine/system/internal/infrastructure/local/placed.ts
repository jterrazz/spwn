import { createHash, randomBytes } from 'node:crypto';
import {
    chmodSync,
    closeSync,
    constants,
    lstatSync,
    mkdirSync,
    openSync,
    readdirSync,
    rmSync,
    writeSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { join } from 'node:path';

// invariant: the door is loaded from a file this process wrote, never from one it finds. The system's temporary folder
// is not this program's alone: Bun writes an embedded addon there and loads a file of the same name and size it finds,
// without reading its bytes. So the bytes the program carries are held to the digest its build fixed, then written,
// under a name no one could guess, into a folder of the state folder it is given that this user alone may enter, and
// made there only if no file holds that name. The folder is judged on every start, and a folder that is not this
// user's alone refuses the start.

// value: where the door is put to be loaded: the file written, or the sentence that says why it is not.
export type Placed = { readonly fd: number; readonly path: string } | { readonly refused: string };

const held = 'door';

// value: the system's word for why a call of `node:fs` failed.
export function code(thrown: unknown): string {
    const told: unknown =
        typeof thrown === 'object' && thrown !== null ? Reflect.get(thrown, 'code') : undefined;
    return typeof told === 'string' ? told : 'an error the system did not name';
}

function described(path: string): Stats | string {
    try {
        return lstatSync(path);
    } catch (error) {
        return `refused: the door is loaded from a folder of this user's alone, and ${path} cannot be read: ${code(error)}`;
    }
}

// invariant: a folder is this user's alone when it is a folder, not a link to one, owned by the user this process runs
// as, and nobody else may write in it; the door's own folder may not even be read or entered by anyone else.
function judged(
    path: string,
    alone: (permissions: number) => boolean,
    repair = '',
): string | undefined {
    const stat = described(path);
    if (typeof stat === 'string') {
        return stat;
    }
    const user = process.getuid?.() ?? -1;
    const permissions = stat.mode % 0o1000;
    const said = (what: string): string =>
        `refused: the door is loaded from a folder of this user's alone, and ${path} is ${what}`;
    if (stat.isSymbolicLink()) {
        return said('a link');
    }
    if (!stat.isDirectory()) {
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

const unwritable = (permissions: number): boolean =>
    Math.floor(permissions / 0o20) % 2 === 0 && Math.floor(permissions / 0o2) % 2 === 0;
const sealed = (permissions: number): boolean => permissions === 0o700;

function made(folder: string): string | undefined {
    try {
        mkdirSync(folder, { mode: 0o700 });
        chmodSync(folder, 0o700);
    } catch (error) {
        if (code(error) !== 'EEXIST') {
            return `refused: the door's folder ${folder} could not be made: ${code(error)}`;
        }
    }
    return undefined;
}

// value: why a name could not be taken away, the system's word, or nothing when it is gone.
export function stayed(path: string): string | undefined {
    try {
        rmSync(path, { force: true });
    } catch (error) {
        return code(error);
    }
    return undefined;
}

function removed(path: string): string | undefined {
    const why = stayed(path);
    return why === undefined ? undefined : `refused: ${path} could not be taken away: ${why}`;
}

// value: how long a door may sit in its folder before it is a leftover. A door lives milliseconds between its write
// and its unlink; a door younger than this may be another start's, being loaded.
const lifetime = 60_000;

// value: whether a door at this path was last written over a minute from now, before or after (a time ahead is a clock
// set back, or a time planted), or the sentence that says why it cannot be told. A door gone meanwhile is not old:
// another start took it away.
function aged(path: string, now: number): boolean | string {
    try {
        return Math.abs(now - lstatSync(path).mtimeMs) > lifetime;
    } catch (error) {
        return code(error) === 'ENOENT' ? false : `refused: ${path} cannot be read: ${code(error)}`;
    }
}

// invariant: a door left in its folder over a minute ago, by a start that did not end or by anyone, is taken away
// before a door is written. A younger door is spared: two starts in one state folder each load their own door, and
// one start's sweep never takes away a door the other has written and not yet loaded.
function swept(folder: string, now: number): string | undefined {
    let names: readonly string[] = [];
    try {
        names = readdirSync(folder);
    } catch (error) {
        return `refused: the door's folder ${folder} cannot be listed: ${code(error)}`;
    }
    for (const name of names.filter((each) => each.startsWith(`${held}-`))) {
        const path = join(folder, name);
        const old = aged(path, now);
        const refused = typeof old === 'string' ? old : old ? removed(path) : undefined;
        if (refused !== undefined) {
            return refused;
        }
    }
    return undefined;
}

// value: how bytes are written through a descriptor from where the last write stopped; the system's, unless a test
// hands one that fails.
export type Write = (fd: number, bytes: Uint8Array, at: number) => number;

// invariant: a door is written only where no name is, through no link, readable and writable by this user alone, and
// a door written in part is taken away, so that no file but a whole door is ever left to be loaded. A door written
// whole answers the descriptor it was written through, still open: what is at its name when it is loaded is held to
// that file, whose number the system gives no other file while it is open.
export function written(
    path: string,
    bytes: Uint8Array,
    write: Write = (fd, given, at) => writeSync(fd, given, at),
): number | string {
    let fd = -1;
    try {
        fd = openSync(
            path,
            constants.O_WRONLY + constants.O_CREAT + constants.O_EXCL + constants.O_NOFOLLOW,
            0o600,
        );
        let at = 0;
        while (at < bytes.length) {
            at += write(fd, bytes, at);
        }
        return fd;
    } catch (error) {
        if (fd >= 0) {
            closeSync(fd);
        }
        const why = fd >= 0 ? stayed(path) : undefined;
        const refused = `refused: the door could not be written at ${path}: ${code(error)}`;
        return why === undefined
            ? refused
            : `${refused}, and the part written could not be taken away: ${why}`;
    }
}

// value: the door's bytes written into the folder `door` of the state folder, after they matched the digest its
// build fixed; or why not, in a sentence. Nothing is written when the bytes or a folder are refused. `now` is the
// instant a leftover's age is measured from, in milliseconds since the epoch.
export function placed(
    state: string,
    bytes: Uint8Array,
    digest: string,
    now: number = Date.now(),
): Placed {
    const carried = createHash('sha256').update(bytes).digest('hex');
    if (carried !== digest.trim()) {
        return {
            refused: `refused: the door this program carries is not the one its build made: its sha256 is ${carried}, and the build fixed ${digest.trim()}`,
        };
    }
    const folder = join(state, held);
    const path = join(folder, `door-${randomBytes(16).toString('hex')}`);
    const refused =
        judged(state, unwritable) ??
        made(folder) ??
        judged(folder, sealed, `: \`chmod 700 ${folder}\` makes it this user's alone`) ??
        swept(folder, now);
    if (refused !== undefined) {
        return { refused };
    }
    const fd = written(path, bytes);
    return typeof fd === 'number' ? { fd, path } : { refused: fd };
}
