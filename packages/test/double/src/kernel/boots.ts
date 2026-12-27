import type { Answers } from './answers.ts';
import {
    chmod,
    described,
    fchmod,
    fsync,
    listed,
    lstat,
    mkdir,
    openExclusive,
    openFile,
    openFolder,
    read,
    realpath,
    removed,
    stat,
    stillAt,
    write,
} from './boot.ts';
import { doorBytes, doorDigest } from './doors.ts';
import type { Doorway } from './way.ts';

async function loaded<Door>(
    way: Doorway,
    { carried }: Answers,
    theDoor: Door,
    where: { readonly fd: number; readonly path: string },
) {
    const told = await carried(() => {
        const node = way.files.inode(way.descriptors.description(where.fd).inode);
        return {
            same: stillAt(way, where.fd, where.path),
            whole:
                node.bytes.length === doorBytes.length &&
                node.bytes.every((byte, at) => byte === doorBytes[at]),
        };
    });
    if ('errno' in told) {
        return told;
    }
    if (!told.value.same) {
        return { moved: true } as const;
    }
    return told.value.whole ? { door: theDoor } : ({ unloaded: true } as const);
}

// value: the boot's verbs that take a path, each answered as a promise through a branch named `boot.<verb>/...`.
function pathsOf(way: Doorway, { answered, done }: Answers) {
    return {
        chmod: async (path: string, mode: number) =>
            await done('boot.chmod', () => {
                chmod(way, path, mode);
            }),
        lstat: async (path: string) => await answered('boot.lstat', () => lstat(way, path)),
        mkdir: async (path: string, mode: number) =>
            await done('boot.mkdir', () => {
                mkdir(way, path, mode);
            }),
        openExclusive: async (path: string, mode: number) =>
            await answered('boot.openExclusive', () => openExclusive(way, path, mode)),
        openFile: async (path: string) =>
            await answered('boot.openFile', () => openFile(way, path)),
        openFolder: async (path: string) =>
            await answered('boot.openFolder', () => openFolder(way, path)),
        readdir: async (path: string) => await answered('boot.readdir', () => listed(way, path)),
        realpath: async (path: string) =>
            await answered('boot.realpath', () => realpath(way, path)),
        rm: async (path: string) =>
            await done('boot.rm', () => {
                removed(way, path);
            }),
        stat: async (path: string) => await answered('boot.stat', () => stat(way, path)),
    };
}

// value: the verbs of the boot's own view of the machine, before any door is loaded, each answered as a promise.
export function bootOf<Door>(
    way: Doorway,
    answers: Answers,
    closed: (fd: number) => void,
    theDoor: Door,
) {
    const { answered, carried, done } = answers;
    return {
        ...pathsOf(way, answers),
        carried: async () =>
            await carried(() => ({ bytes: doorBytes.slice(), digest: doorDigest })),
        close: async (fd: number) =>
            await done('boot.close', () => {
                closed(fd);
            }),
        fchmod: async (fd: number, mode: number) =>
            await done('boot.fchmod', () => {
                fchmod(way, fd, mode);
            }),
        fstat: async (fd: number) => await answered('boot.fstat', () => described(way, fd)),
        fsync: async (fd: number) =>
            await done('boot.fsync', () => {
                fsync(way, fd);
            }),
        load: async (fd: number, path: string) => await loaded(way, answers, theDoor, { fd, path }),
        read: async (fd: number, count: number, _into?: Uint8Array, at?: number) =>
            await answered('boot.read', () => read(way, fd, count, at)),
        write: async (fd: number, bytes: Uint8Array, at: number) =>
            await answered('boot.write', () => write(way, fd, bytes, at)),
    };
}
