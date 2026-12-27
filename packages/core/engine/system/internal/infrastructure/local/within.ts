import { failed } from '../../../contract/errors.ts';
import type { Door, Kernel, Stat } from '../../../contract/kernel.ts';
import type { Appending, FileMark, Inner, Portion } from '../../../contract/local.ts';

// value: where a file of an inner folder is: the door, the inner folder's descriptor, and the path it is told by.
type At = { readonly door: Door; readonly fd: number; readonly path: string };

type Opened = { readonly fd: number; readonly stat: Stat };

const chunk = 65_536;

// value: whether a file is its owner's alone: a regular file of one name that neither the group nor the others may
// read.
function own(kernel: Kernel, stat: Stat): boolean {
    return (
        stat.kind === 'file' &&
        stat.uid === kernel.self.uid &&
        stat.nlink === 1 &&
        stat.mode % 0o100 === 0
    );
}

// invariant: a file of the inner folder is judged by its own descriptor once opened, never by its name: one that is
// not its owner's alone is closed and refused.
async function judgedOpen(
    kernel: Kernel,
    at: At,
    opened: { readonly flags: number; readonly name: string },
): Promise<Opened | string | undefined> {
    const { door } = at;
    const told = await door.openat(at.fd, opened.name, opened.flags, 0o600);
    if ('errno' in told) {
        if (told.errno === door.constants.ENOENT) {
            return undefined;
        }
        return told.errno === door.constants.ELOOP
            ? `refused: ${at.path}/${opened.name} is a link`
            : `refused: ${at.path}/${opened.name} cannot be opened: ${kernel.named(told.errno)}`;
    }
    const stat = await kernel.boot.fstat(told.value);
    if ('errno' in stat || !own(kernel, stat.value)) {
        await door.close(told.value);
        return `refused: ${at.path}/${opened.name} is not a file of its own`;
    }
    return { fd: told.value, stat: stat.value };
}

// invariant: a file that holds more than `past` bytes is moved aside under `older` through the inner folder's
// descriptor before it is opened, and only when it is a regular file read with no link followed.
async function asided(
    kernel: Kernel,
    at: At,
    file: { readonly name: string; readonly older: string; readonly past: number },
): Promise<string | undefined> {
    const { door } = at;
    const was = await door.fstatat(at.fd, file.name, door.constants.AT_SYMLINK_NOFOLLOW);
    if (!('value' in was) || was.value.kind !== 'file' || was.value.size <= file.past) {
        return undefined;
    }
    const moved = await door.renameat(at.fd, file.name, file.older, 0);
    return 'errno' in moved
        ? `refused: ${at.path}/${file.name} cannot be moved aside: ${kernel.named(moved.errno)}`
        : undefined;
}

// invariant: a descriptor opened to be written is written at the place the last write ended, its size when it was
// opened first, so its lines follow the ones already there; a write the system cuts short is written on from where it
// stopped.
async function appended(
    kernel: Kernel,
    at: At,
    file: { readonly name: string; readonly older: string; readonly past: number },
): Promise<Appending | string> {
    const { door } = at;
    const aside = await asided(kernel, at, file);
    if (aside !== undefined) {
        return aside;
    }
    const numbers = door.constants;
    const flags = numbers.O_WRONLY + numbers.O_CREAT + numbers.O_NOFOLLOW;
    const opened = await judgedOpen(kernel, at, { flags, name: file.name });
    if (opened === undefined) {
        return `refused: ${at.path}/${file.name} cannot be opened: ENOENT`;
    }
    if (typeof opened === 'string') {
        return opened;
    }
    let place = opened.stat.size;
    return {
        close: async () => {
            await door.close(opened.fd);
        },
        write: async (bytes) => {
            for (let done = 0; done < bytes.length;) {
                const wrote = await kernel.boot.write(
                    opened.fd,
                    bytes.subarray(done),
                    place,
                    'log',
                );
                if ('errno' in wrote) {
                    throw failed.of(`${at.path}/${file.name}: ${kernel.named(wrote.errno)}`);
                }
                done += wrote.value;
                place += wrote.value;
            }
        },
    };
}

// invariant: read up to the size seen on the opened descriptor. Short reads advance by the bytes received.
async function drained(
    kernel: Kernel,
    opened: Opened,
    offset: number,
): Promise<string | Uint8Array> {
    const parts: Uint8Array[] = [];
    for (let at = offset; at < opened.stat.size;) {
        const count = Math.min(chunk, opened.stat.size - at);
        const told = await kernel.boot.read(opened.fd, count, undefined, at);
        if ('errno' in told) {
            return kernel.named(told.errno);
        }
        if (told.value.length === 0) {
            break;
        }
        parts.push(told.value);
        at += told.value.length;
    }
    return Buffer.concat(parts);
}

async function read(
    kernel: Kernel,
    at: At,
    name: string,
    from?: FileMark,
): Promise<Portion | string | undefined> {
    const { door } = at;
    const numbers = door.constants;
    const opened = await judgedOpen(kernel, at, {
        flags: numbers.O_RDONLY + numbers.O_NOFOLLOW,
        name,
    });
    if (opened === undefined || typeof opened === 'string') {
        return opened;
    }
    try {
        const { dev, ino, size } = opened.stat;
        const offset =
            from?.file.dev === dev && from.file.ino === ino && size >= from.offset
                ? from.offset
                : 0;
        const bytes = await drained(kernel, opened, offset);
        if (typeof bytes === 'string') {
            return `refused: ${at.path}/${name} cannot be read`;
        }
        return { bytes, file: { dev, ino }, offset };
    } finally {
        await door.close(opened.fd);
    }
}

// value: whether a descriptor holds a folder of its user's alone at 0700.
async function alone(kernel: Kernel, fd: number): Promise<boolean> {
    const stat = await kernel.boot.fstat(fd);
    return (
        'value' in stat &&
        stat.value.kind === 'folder' &&
        stat.value.uid === kernel.self.uid &&
        stat.value.mode % 0o1_0000 === 0o700
    );
}

// invariant: the inner folder is made at 0700 through the held folder's descriptor when asked, then opened through
// it with no link followed, and held only when its descriptor says a folder of its user's alone at 0700.
export async function within(
    kernel: Kernel,
    door: Door,
    where: {
        readonly folder: number;
        readonly making: boolean;
        readonly name: string;
        readonly state: string;
    },
): Promise<Inner | string | undefined> {
    const { folder, name, state } = where;
    const numbers = door.constants;
    const path = `${state}/${name}`;
    if (where.making) {
        const made = await door.mkdirat(folder, name, 0o700);
        if ('errno' in made && made.errno !== numbers.EEXIST) {
            return `refused: ${path} could not be made: ${kernel.named(made.errno)}`;
        }
    }
    const flags = numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW;
    const told = await door.openat(folder, name, flags, 0);
    if ('errno' in told) {
        if (told.errno === numbers.ENOENT && !where.making) {
            return undefined;
        }
        return told.errno === numbers.ELOOP || told.errno === numbers.ENOTDIR
            ? `refused: ${path} is a link, or no folder`
            : `refused: ${path} cannot be opened: ${kernel.named(told.errno)}`;
    }
    const fd = told.value;
    if (!(await alone(kernel, fd))) {
        await door.close(fd);
        return `refused: ${path} is not yours alone with mode 0700`;
    }
    const at = { door, fd, path };
    return {
        appended: async (file, aside) => await appended(kernel, at, { name: file, ...aside }),
        close: async () => {
            await door.close(fd);
        },
        read: async (file, from) => await read(kernel, at, file, from),
    };
}
