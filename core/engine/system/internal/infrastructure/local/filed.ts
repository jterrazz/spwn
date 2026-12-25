import {
    chmodSync,
    closeSync,
    fchmodSync,
    constants as files,
    fstatSync,
    fsyncSync,
    lstatSync,
    mkdirSync,
    openSync,
    readdirSync,
    read as readFrom,
    realpathSync,
    rmSync,
    statSync,
    writeSync,
} from 'node:fs';
import { constants as system } from 'node:os';

import type { Answer, Boot } from '../../../contract/kernel.ts';
import { done, settled, described as stated } from './answered.ts';
import type { Numbering } from './answered.ts';

// value: the nine bits of permission and the three above them: every bit a mode may hold.
const modeBits = 0o7777;

// value: the most bytes one read is asked for, 16 MiB.
const mostRead = 16_777_216;

// invariant: a mode is set only as it is given, and a read asks for a whole count: a mode with a bit past the twelve a
// mode holds, or a count that is no whole number or past the most, is refused as the system refuses an argument,
// never cut or rounded to what fits.
function refused(given: number, most: number): Answer<never> | undefined {
    return Number.isInteger(given) && given >= 0 && given <= most
        ? undefined
        : { errno: system.errno.EINVAL };
}

// value: the bytes that follow the place the last read left, as many as there were up to the count, none at the end: in
// the buffer handed, when one is, which must hold the count, EINVAL otherwise.
async function read(
    numbered: Numbering['numbered'],
    fd: number,
    count: number,
    into?: Uint8Array,
): Promise<Answer<Uint8Array>> {
    const bytes = into ?? new Uint8Array(count);
    if (bytes.length < count) {
        return { errno: system.errno.EINVAL };
    }
    return await new Promise((resolve) => {
        readFrom(fd, bytes, 0, count, null, (error, got) => {
            resolve(
                error === null ? { value: bytes.subarray(0, got) } : { errno: numbered(error) },
            );
        });
    });
}

// value: EINVAL for a descriptor opened to append, which `appending` holds.
function appended(fd: number, appending: ReadonlySet<number>): Answer<never> | undefined {
    return appending.has(fd) ? { errno: system.errno.EINVAL } : undefined;
}

// invariant: the verbs on a descriptor that need no door, the door's own descriptors among them, each run at once and
// answered as a promise settled with it, but a read: it is made away from the engine's one thread, which answers
// other calls while the bytes come, so a file read whole in chunks never holds it. A write puts its bytes at the place it is given, so a descriptor opened to
// append is never written: Linux would append the bytes and macOS put them at the place, and the kernel answers one
// thing on both, EINVAL.
export function described(
    numbered: Numbering['numbered'],
    appending: ReadonlySet<number>,
): Pick<Boot, 'fchmod' | 'fstat' | 'fsync' | 'read' | 'write'> {
    return {
        fchmod: async (fd, mode) =>
            refused(mode, modeBits) ??
            (await done(numbered, () => {
                fchmodSync(fd, mode);
            })),
        fstat: async (fd) => await settled(numbered, () => stated(fstatSync(fd, { bigint: true }))),
        fsync: async (fd) =>
            await done(numbered, () => {
                fsyncSync(fd);
            }),
        read: async (fd, count, into) =>
            refused(count, mostRead) ?? (await read(numbered, fd, count, into)),
        write: async (fd, bytes, at) =>
            refused(at, Number.MAX_SAFE_INTEGER) ??
            appended(fd, appending) ??
            (await settled(numbered, () => writeSync(fd, bytes, 0, bytes.length, at))),
    };
}

// value: EINVAL for a path that does not start at the root.
function rooted(path: string): Answer<never> | undefined {
    return path.startsWith('/') ? undefined : { errno: system.errno.EINVAL };
}

// invariant: the verbs of the system's files on a path, which need no door, each run at once and answered as a promise
// settled with it, a refusal numbered by `numbered`; a descriptor closed through them is told to `closed` first, so
// that the process does not let it go again at its end. A path a file is opened, stated or resolved by is read from
// the root, never from the folder this process stands in: one that does not start at `/` is refused with EINVAL.
export function filed(
    closed: (fd: number) => void,
    numbered: Numbering['numbered'],
): Omit<Boot, 'carried' | 'fchmod' | 'fstat' | 'fsync' | 'load' | 'read' | 'write'> {
    return {
        chmod: async (path, mode) =>
            await done(numbered, () => {
                chmodSync(path, mode);
            }),
        close: async (fd) => {
            closed(fd);
            return await done(numbered, () => {
                closeSync(fd);
            });
        },
        lstat: async (path) =>
            await settled(numbered, () => stated(lstatSync(path, { bigint: true }))),
        mkdir: async (path, mode) =>
            await done(numbered, () => {
                mkdirSync(path, { mode });
            }),
        openExclusive: async (path, mode) =>
            await settled(numbered, () =>
                openSync(
                    path,
                    files.O_WRONLY + files.O_CREAT + files.O_EXCL + files.O_NOFOLLOW,
                    mode,
                ),
            ),
        openFile: async (path) =>
            rooted(path) ??
            (await settled(numbered, () =>
                openSync(path, files.O_RDONLY + files.O_NOFOLLOW + files.O_NONBLOCK),
            )),
        openFolder: async (path) =>
            await settled(numbered, () =>
                openSync(path, files.O_RDONLY + files.O_DIRECTORY + files.O_NOFOLLOW),
            ),
        readdir: async (path) => await settled(numbered, () => readdirSync(path)),
        realpath: async (path) =>
            rooted(path) ?? (await settled(numbered, () => realpathSync.native(path))),
        rm: async (path) =>
            await done(numbered, () => {
                rmSync(path, { force: true });
            }),
        stat: async (path) =>
            rooted(path) ??
            (await settled(numbered, () => stated(statSync(path, { bigint: true })))),
    };
}
