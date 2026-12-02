import { randomBytes } from 'node:crypto';
import {
    chmodSync,
    closeSync,
    constants as files,
    fstatSync,
    lstatSync,
    mkdirSync,
    openSync,
    readdirSync,
    rmSync,
    writeSync,
} from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { constants as system } from 'node:os';

import type {
    Answer,
    Described,
    Door,
    Kernel,
    Kind,
    Listener,
    Load,
    Releasable,
    Signal,
    Stat,
} from '../../../contract/kernel.ts';
import { carried, loaded } from './door.ts';
import type { Door as Native } from './door.ts';
import { listened } from './listened.ts';

// invariant: the real kernel: the verbs before the door over `node:fs`, the door this program carries loaded through
// `door.ts`, the sockets over Bun, the clock, randomness and the process. Every verb runs its system call at once and
// answers a promise settled with it. A change of the process's mask or folder happens only inside `listen` and inside
// a listener's letting go, set and set back with no `await` between, so no other code of the process ever runs while
// it is changed.

const unnamed = 'an error the system did not name';

function errnoOf(thrown: unknown): number {
    const told: unknown =
        typeof thrown === 'object' && thrown !== null ? Reflect.get(thrown, 'code') : undefined;
    const known: unknown = typeof told === 'string' ? Reflect.get(system.errno, told) : undefined;
    return typeof known === 'number' ? known : system.errno.EIO;
}

function named(errno: number): string {
    return Object.entries(system.errno).find(([, number]) => number === errno)?.[0] ?? unnamed;
}

function kindOf(mode: number, format: number, kinds: Readonly<Record<number, Kind>>): Kind {
    return kinds[mode & format] ?? 'other';
}

const fileKinds: Readonly<Record<number, Kind>> = {
    [files.S_IFDIR]: 'folder',
    [files.S_IFLNK]: 'link',
    [files.S_IFREG]: 'file',
    [files.S_IFSOCK]: 'socket',
};

function described(stat: BigIntStats): Described {
    const mode = Number(stat.mode);
    return {
        dev: stat.dev,
        ino: stat.ino,
        kind: kindOf(mode, files.S_IFMT, fileKinds),
        mode,
        mtime: Number(stat.mtimeMs),
        nlink: Number(stat.nlink),
        size: Number(stat.size),
        uid: Number(stat.uid),
    };
}

// value: a call of `node:fs` answered: its value, or the system's number for why it threw.
function settled<Value>(call: () => Value): Promise<Answer<Value>> {
    try {
        return Promise.resolve({ value: call() });
    } catch (error) {
        return Promise.resolve({ errno: errnoOf(error) });
    }
}

function same(one: Releasable, other: Releasable): boolean {
    if ('fd' in one) {
        return 'fd' in other && one.fd === other.fd;
    }
    return 'listener' in other && one.listener === other.listener;
}

// value: the door handed as promises, each verb run at once; a descriptor closed through it leaves the list of what
// the process lets go at its end.
function promised(native: Native, closed: (fd: number) => void): Door {
    const { constants } = native;
    const kinds: Readonly<Record<number, Kind>> = {
        [constants.S_IFDIR]: 'folder',
        [constants.S_IFLNK]: 'link',
        [constants.S_IFREG]: 'file',
        [constants.S_IFSOCK]: 'socket',
    };
    return {
        close: async (fd) => {
            closed(fd);
            return await settled(() => {
                closeSync(fd);
            });
        },
        constants,
        fchmodat: async (dir, name, mode) => await Promise.resolve(native.fchmodat(dir, name, mode)),
        flock: async (fd, operation) => await Promise.resolve(native.flock(fd, operation)),
        fstatat: async (dir, path, flags) => {
            const told = native.fstatat(dir, path, flags);
            return await Promise.resolve(
                'errno' in told
                    ? told
                    : {
                          value: {
                              ...told.value,
                              kind: kindOf(told.value.mode, constants.S_IFMT, kinds),
                          } satisfies Stat,
                      },
            );
        },
        getsid: async (pid) => await Promise.resolve(native.getsid(pid)),
        mkdirat: async (dir, name, mode) => await Promise.resolve(native.mkdirat(dir, name, mode)),
        openat: async (dir, name, flags, mode) =>
            await Promise.resolve(native.openat(dir, name, flags, mode)),
        peercred: async (connection) => {
            const descriptor: unknown = Reflect.get(connection, 'fd');
            return await Promise.resolve(
                typeof descriptor === 'number'
                    ? native.peercred(descriptor)
                    : { errno: constants.EBADF },
            );
        },
        readdir: async (fd) => await Promise.resolve(native.readdir(fd)),
        readlinkat: async (dir, name) => await Promise.resolve(native.readlinkat(dir, name)),
        renameat: async (dir, from, to, flags) =>
            await Promise.resolve(native.renameat(dir, from, to, flags)),
        unlinkat: async (dir, name, flags) =>
            await Promise.resolve(native.unlinkat(dir, name, flags)),
    };
}

// value: the folder the process stands in, held by a descriptor, so that it can come back to it by that descriptor.
function here(): Answer<number> {
    try {
        return { value: openSync('.', files.O_RDONLY + files.O_DIRECTORY) };
    } catch (error) {
        return { errno: errnoOf(error) };
    }
}

// invariant: the process stands in the folder `dir` holds for the length of `act` alone, and is back where it stood
// when `act` ends, whatever it ends by; `act` runs synchronously, so nothing else of the process sees it moved.
function inside<Value>(native: Native, dir: number, act: () => Answer<Value>): Answer<Value> {
    const came = here();
    if ('errno' in came) {
        return came;
    }
    try {
        const entered = native.fchdir(dir);
        if ('errno' in entered) {
            return entered;
        }
        try {
            return act();
        } finally {
            native.fchdir(came.value);
        }
    } finally {
        closeSync(came.value);
    }
}

export function realKernel(): Kernel {
    const releasing: Releasable[] = [];
    let opened: Native | undefined;
    const drop = (handle: Releasable): void => {
        const at = releasing.findIndex((each) => same(each, handle));
        if (at >= 0) {
            releasing.splice(at, 1);
        }
    };
    const closed = (fd: number): void => {
        drop({ fd });
    };
    const release = (handle: Releasable): void => {
        if ('fd' in handle) {
            try {
                closeSync(handle.fd);
            } catch {
                return;
            }
            return;
        }
        handle.listener.stop();
    };
    const listen = (native: Native, dir: number, name: string, mode: number): Answer<Listener> => {
        const before = process.umask(0o777 - (mode % 0o1000));
        try {
            return inside(native, dir, () => {
                try {
                    return { value: listened(name) };
                } catch (error) {
                    return { errno: errnoOf(error) };
                }
            });
        } finally {
            process.umask(before);
        }
    };
    const kept = (native: Native, dir: number, inner: Listener): Listener => {
        let stopped = false;
        const listener: Listener = {
            accept: async () => await inner.accept(),
            stop: () => {
                if (stopped) {
                    return;
                }
                stopped = true;
                drop({ listener });
                inside(native, dir, () => {
                    inner.stop();
                    return { value: undefined };
                });
            },
        };
        return listener;
    };
    return {
        boot: {
            carried: async () => await settled(carried),
            chmod: async (path, mode) =>
                await settled(() => {
                    chmodSync(path, mode);
                }),
            close: async (fd) => {
                closed(fd);
                return await settled(() => {
                    closeSync(fd);
                });
            },
            fstat: async (fd) => await settled(() => described(fstatSync(fd, { bigint: true }))),
            load: async (fd, path): Promise<Load> => {
                const told = loaded(fd, path);
                if ('door' in told) {
                    opened = told.door;
                    return await Promise.resolve({ door: promised(told.door, closed) });
                }
                return await Promise.resolve(
                    'code' in told ? { errno: errnoOf({ code: told.code }) } : told,
                );
            },
            lstat: async (path) => await settled(() => described(lstatSync(path, { bigint: true }))),
            mkdir: async (path, mode) =>
                await settled(() => {
                    mkdirSync(path, { mode });
                }),
            openExclusive: async (path, mode) =>
                await settled(() =>
                    openSync(
                        path,
                        files.O_WRONLY + files.O_CREAT + files.O_EXCL + files.O_NOFOLLOW,
                        mode,
                    ),
                ),
            openFolder: async (path) =>
                await settled(() =>
                    openSync(path, files.O_RDONLY + files.O_DIRECTORY + files.O_NOFOLLOW),
                ),
            readdir: async (path) => await settled(() => readdirSync(path)),
            rm: async (path) =>
                await settled(() => {
                    rmSync(path, { force: true });
                }),
            write: async (fd, bytes, at) => await settled(() => writeSync(fd, bytes, at)),
        },
        clock: {
            monotonic: () => performance.now(),
            now: () => Date.now(),
            timer: async (at) => {
                await Bun.sleep(Math.max(0, at - Date.now()));
            },
        },
        dial: async (path, bound) => {
            const dialled = Bun.connect({ socket: { data: () => undefined }, unix: path }).then(
                (connection): Answer<{ readonly end: () => void }> => ({
                    value: { end: () => connection.end() },
                }),
                (error: unknown): Answer<{ readonly end: () => void }> => ({
                    errno: errnoOf(error),
                }),
            );
            if (bound === undefined) {
                return await dialled;
            }
            const late = Bun.sleep(bound).then(
                (): Answer<{ readonly end: () => void }> => ({ errno: system.errno.ETIMEDOUT }),
            );
            return await Promise.race([dialled, late]);
        },
        listen: async (dir, name, mode) => {
            const native = opened;
            if (native === undefined) {
                return await Promise.resolve({ errno: system.errno.EBADF });
            }
            const told = listen(native, dir, name, mode);
            return await Promise.resolve(
                'errno' in told ? told : { value: kept(native, dir, told.value) },
            );
        },
        named,
        random: (count) => new Uint8Array(randomBytes(count)),
        self: {
            exit: (code) => {
                for (const handle of releasing.splice(0).toReversed()) {
                    release(handle);
                }
                return process.exit(code);
            },
            gid: process.getgid?.() ?? -1,
            pid: process.pid,
            releaseAtExit: (handle) => {
                releasing.push(handle);
            },
            signalled: (handler) => {
                const signals: readonly Signal[] = ['SIGTERM', 'SIGINT'];
                const told = (signal: Signal): void => {
                    handler(signal);
                };
                for (const signal of signals) {
                    process.on(signal, told);
                }
                return () => {
                    for (const signal of signals) {
                        process.off(signal, told);
                    }
                };
            },
            uid: process.getuid?.() ?? -1,
        },
    };
}
