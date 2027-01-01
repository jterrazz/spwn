import { noFolder } from '../../../contract/errors.ts';
import type { Files as Door } from '../../../contract/files.ts';
import type { Kernel, Door as Verbs } from '../../../contract/kernel.ts';
import type { Opened } from '../../../contract/local.ts';
import { account } from '../../application/account.ts';
import { Files } from '../../application/files.ts';
import { found, held, trusted } from './held.ts';
import { housed } from './housed.ts';
import { borrowed, opened as loaded } from './placed.ts';
import type { Opened as Loaded } from './placed.ts';

// invariant: the system the engine runs on, opened once at its start over the kernel it is composed with: the folders
// from the home to the folder of the state judged first, then the door loaded from that folder alone. Whatever
// refuses it, or throws on the way, is a sentence, and nothing of the door is handed.
export async function opened(kernel: Kernel, state: string, home: string): Promise<Opened> {
    try {
        const refused = await trusted(kernel, state, home);
        return refused === undefined
            ? await composed(kernel, await loaded(kernel, state))
            : { refused };
    } catch (error) {
        return { refused: `refused: the system could not be opened: ${described(error)}` };
    }
}

// value: the system's temporary folder, outside every home, the same path on both systems.
const temporary = '/tmp';

// invariant: the system a reader with no engine opens: the folders from the home to the folder of the state judged as
// the engine's start judges them, and none made: one not there opens nothing, and loads no door. Where they all stand,
// the door is loaded from a folder of its own under the system's temporary folder, taken away before it is handed, so
// the reader writes nothing in the home.
export async function standing(
    kernel: Kernel,
    state: string,
    home: string,
): Promise<Opened | undefined> {
    try {
        const told = await found(kernel, state, home);
        if (told === false) {
            return undefined;
        }
        return typeof told === 'string'
            ? { refused: told }
            : await composed(kernel, await borrowed(kernel, temporary));
    } catch (error) {
        return { refused: `refused: the system could not be opened: ${described(error)}` };
    }
}

// value: the door for a reader that opens no folder of the home, loaded from a folder of its own under the system's
// temporary folder and taken away before it is handed.
export async function aside(kernel: Kernel): Promise<Verbs> {
    const told = await borrowed(kernel, temporary);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.door;
}

async function composed(kernel: Kernel, told: Loaded): Promise<Opened> {
    if ('refused' in told) {
        return told;
    }
    const { door } = told;
    const kept = new Map<string, Door>();
    return {
        local: {
            account: async () => await account(door),
            alive: async (pid) => {
                if (!Number.isSafeInteger(pid) || pid <= 0) {
                    return false;
                }
                const sent = await kernel.kill(pid, 0);
                return !('errno' in sent) || kernel.named(sent.errno) === 'EPERM';
            },
            dial: async (path) => {
                const dialled = await kernel.dial(path);
                return 'errno' in dialled
                    ? await Promise.reject(new Error(kernel.named(dialled.errno)))
                    : dialled.value;
            },
            enclave: door.enclave,
            exit: (code) => kernel.self.exit(code),
            field: door.field,
            files: async (root) => await folder(kernel, door, root, kept),
            held: async (at) => await held(kernel, door, at),
            housed: async (where) => await housed(kernel, door, where),
            keychain: door.keychain,
            now: () => kernel.clock.now(),
            peer: async (connection) => {
                const user = await door.peercred(connection);
                if ('errno' in user) {
                    // invariant: EINVAL says the connection is over, and nothing else of a socket the runtime handed:
                    // the runtime closed it, so it holds no descriptor, or macOS found no one at its other end. A
                    // peer still there that cannot be read is any other number.
                    return user.errno === door.constants.EINVAL ? { gone: true } : user;
                }
                const pid = await door.peerpid(connection);
                return 'errno' in pid || pid.value === 0
                    ? user
                    : { pid: pid.value, value: user.value };
            },
            pid: kernel.self.pid,
            signalled: (handler) => kernel.self.signalled(['SIGTERM', 'SIGINT'], handler),
            uid: kernel.self.uid,
            visited: async (root, use) => {
                const { fd } = await reached(kernel, root);
                try {
                    return await use(new Files(kernel, door, fd));
                } finally {
                    await kernel.boot.close(fd);
                }
            },
            wait: async (ms, cancelled, reason) => {
                await kernel.clock.timer(kernel.clock.now() + ms, cancelled, reason);
            },
        },
    };
}

// invariant: the root is resolved once, its links followed, then opened as a folder with no link at its end; what cannot
// be resolved or opened is no folder. What it answers is its caller's to close.
async function reached(
    kernel: Kernel,
    root: string,
): Promise<{ readonly fd: number; readonly known: string }> {
    const resolved = await kernel.boot.realpath(root);
    if ('errno' in resolved) {
        throw noFolder.because(root, kernel.named(resolved.errno));
    }
    const fd = await kernel.boot.openFolder(resolved.value);
    if ('errno' in fd) {
        throw noFolder.because(root, kernel.named(fd.errno));
    }
    const stat = await kernel.boot.fstat(fd.value);
    if ('errno' in stat) {
        await kernel.boot.close(fd.value);
        throw noFolder.because(root, kernel.named(stat.errno));
    }
    return { fd: fd.value, known: `${String(stat.value.dev)}:${String(stat.value.ino)}` };
}

// invariant: a folder asked is held by its descriptor from then on. One files are held per folder,
// known by its device and its number: a folder asked again, by any name, answers the files that hold it, and the
// descriptor opened to know it is closed, so the descriptors held are the folders asked, however often.
async function folder(
    kernel: Kernel,
    door: Verbs,
    root: string,
    kept: Map<string, Door>,
): Promise<Door> {
    const { fd, known } = await reached(kernel, root);
    const already = kept.get(known);
    if (already !== undefined) {
        await kernel.boot.close(fd);
        return already;
    }
    const files = new Files(kernel, door, fd);
    kept.set(known, files);
    return files;
}

function described(thrown: unknown): string {
    const told: unknown =
        typeof thrown === 'object' && thrown !== null ? Reflect.get(thrown, 'code') : undefined;
    return typeof told === 'string' ? told : 'an error the system did not name';
}
