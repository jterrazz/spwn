import { createHash } from 'node:crypto';

import { Refusal } from '../fs/files.ts';
import type { Actor, Files } from '../fs/files.ts';
import { RefusedError } from '../refused.ts';
import * as boot from './boot.ts';
import * as door from './door.ts';
import type { Doorway } from './door.ts';
import { namedBy, numbersOf } from './numbers.ts';
import type { Numbers } from './numbers.ts';
import { Descriptors } from './opened.ts';

// value: a process of the machine: who it runs as, its groups, the mask its files are made under, and its number.
export interface ProcessOptions {
    readonly gid?: number;
    readonly groups?: readonly number[];
    readonly pid?: number;
    readonly uid: number;
    readonly umask?: number;
}

// value: an account the machine's list of users holds: its name and its home.
export interface Account {
    readonly home: string;
    readonly name: string;
}

type Answer<Value> = { readonly errno: number } | { readonly value: Value };

// value: what a handed process lets go at its end: a descriptor, or a listener.
type Releasable = { readonly fd: number } | { readonly listener: { readonly stop: () => void } };

// value: the bytes the emulated door is, which the machine's kernel loads and no other.
const doorBytes = new TextEncoder().encode('the emulated door of @spwn/emulate\n');

// invariant: what the emulated kernel does not hold yet is refused, never answered: the processes, the sockets and
// the stream a process is held by are EMULATE-PROCESS's, and an answer nobody proved is no answer.
function unheld(verb: string): never {
    throw new RefusedError(
        `nobody has proven what ${verb} answers on the emulated kernel yet: it comes with EMULATE-PROCESS`,
    );
}

// value: a seeded draw of bytes, the same on every machine laid with the same seed.
function drawn(seed: number): (count: number) => Uint8Array {
    let state = seed % 2_147_483_647 || 1;
    return (count) =>
        Uint8Array.from({ length: count }, () => {
            state = (state * 48_271) % 2_147_483_647;
            return state % 256;
        });
}

// value: the emulated kernel of one process of the machine: every verb of the contract the system brick stands on,
// over the machine's files, each answered as a promise; a refusal is the number its system gives it, and a code no
// system numbers, as the runtime throws one, is numbered below zero as the real kernel numbers it.
export function emulatedKernel(
    files: Files,
    given: ProcessOptions,
    world: { readonly account: (uid: number) => Account | undefined; readonly seed: number },
) {
    const numbers: Numbers = numbersOf(files.state.system);
    const thrown: string[] = [];
    const named = namedBy(files.state.system, thrown);
    const gid = given.gid ?? given.uid;
    const actor: Actor = {
        gid,
        groups: given.groups ?? [gid],
        uid: given.uid,
        umask: given.umask ?? 0o022,
    };
    const descriptors = new Descriptors(files, numbers);
    const way: Doorway = { actor, descriptors, files, numbers };
    const releasing: Releasable[] = [];

    function numbered(error: unknown): number {
        if (!(error instanceof Refusal)) {
            throw error;
        }
        const known = numbers[error.errno];
        if (typeof known === 'number') {
            return known;
        }
        if (!thrown.includes(error.errno)) {
            thrown.push(error.errno);
        }
        return -(thrown.indexOf(error.errno) + 1);
    }

    async function answered<Value>(call: () => Value): Promise<Answer<Value>> {
        try {
            return await Promise.resolve({ value: call() });
        } catch (error) {
            return await Promise.resolve({ errno: numbered(error) });
        }
    }

    async function done(call: () => unknown): Promise<Answer<undefined>> {
        const told = await answered(call);
        return 'errno' in told ? told : { value: undefined };
    }

    function closed(fd: number): void {
        descriptors.close(fd);
        const at = releasing.findIndex((each) => 'fd' in each && each.fd === fd);
        if (at !== -1) {
            releasing.splice(at, 1);
        }
    }

    const theDoor = {
        close: async (fd: number) => await done(() => closed(fd)),
        constants: numbers,
        dup: async (fd: number) => await answered(() => descriptors.dup(fd)),
        fchmodat: async (dir: number, name: string, mode: number) =>
            await done(() => door.fchmodat(way, dir, name, mode)),
        flock: async (fd: number, operation: number) =>
            await done(() => descriptors.flock(fd, operation)),
        fstatat: async (dir: number, path: string, flags: number) =>
            await answered(() => door.fstatat(way, dir, path, flags)),
        getpgid: async (_pid: number) => await Promise.resolve(unheld('getpgid')),
        getpwuid: async () =>
            await answered(() => {
                const account = world.account(actor.uid);
                if (account === undefined) {
                    throw new Refusal('ENOENT');
                }
                return account;
            }),
        getsid: async (_pid: number) => await Promise.resolve(unheld('getsid')),
        linkat: async (dir: number, from: string, to: string) =>
            await done(() => door.linkat(way, dir, [from, to])),
        mkdirat: async (dir: number, name: string, mode: number) =>
            await done(() => door.mkdirat(way, dir, name, mode)),
        openat: async (dir: number, name: string, flags: number, mode: number) =>
            await answered(() => door.openat(way, dir, name, flags, mode)),
        peercred: async (_connection: object) => await Promise.resolve(unheld('peercred')),
        readdir: async (fd: number) => await answered(() => door.readdir(way, fd)),
        readlinkat: async (dir: number, name: string) =>
            await answered(() => door.readlinkat(way, dir, name)),
        renameat: async (dir: number, from: string, to: string, flags: number) =>
            await done(() => door.renameat(way, dir, [from, to], flags)),
        symlinkat: async (dir: number, name: string, target: string) =>
            await done(() => door.symlinkat(way, dir, name, target)),
        unlinkat: async (dir: number, name: string, flags: number) =>
            await done(() => door.unlinkat(way, dir, name, flags)),
    };

    const digest = createHash('sha256').update(doorBytes).digest('hex');

    return {
        boot: {
            carried: async () => await answered(() => ({ bytes: doorBytes.slice(), digest })),
            chmod: async (path: string, mode: number) =>
                await done(() => boot.chmod(way, path, mode)),
            close: async (fd: number) => await done(() => closed(fd)),
            fchmod: async (fd: number, mode: number) =>
                await done(() => boot.fchmod(way, fd, mode)),
            fstat: async (fd: number) => await answered(() => boot.described(way, fd)),
            fsync: async (fd: number) => await done(() => boot.fsync(way, fd)),
            load: async (fd: number, path: string) => {
                const told = await answered(() => {
                    const node = files.inode(descriptors.description(fd).inode);
                    return {
                        same: boot.stillAt(way, fd, path),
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
            },
            lstat: async (path: string) => await answered(() => boot.lstat(way, path)),
            mkdir: async (path: string, mode: number) =>
                await done(() => boot.mkdir(way, path, mode)),
            openExclusive: async (path: string, mode: number) =>
                await answered(() => boot.openExclusive(way, path, mode)),
            openFile: async (path: string) => await answered(() => boot.openFile(way, path)),
            openFolder: async (path: string) => await answered(() => boot.openFolder(way, path)),
            read: async (fd: number, count: number) =>
                await answered(() => boot.read(way, fd, count)),
            readdir: async (path: string) => await answered(() => boot.listed(way, path)),
            realpath: async (path: string) => await answered(() => boot.realpath(way, path)),
            rm: async (path: string) => await done(() => boot.removed(way, path)),
            stat: async (path: string) => await answered(() => boot.stat(way, path)),
            write: async (fd: number, bytes: Uint8Array, at: number) =>
                await answered(() => boot.write(way, fd, bytes, at)),
        },
        clock: {
            monotonic: () => files.state.clock,
            now: () => files.state.clock,
            timer: async (at: number, _cancelled?: AbortSignal) => {
                files.state.clock = Math.max(files.state.clock, at);
                await Promise.resolve();
            },
        },
        dial: async (_path: string) => await Promise.resolve(unheld('dial')),
        isatty: async (_fd: number) => await Promise.resolve({ value: false }),
        kill: async (_pid: number, _signal: 0 | 'SIGINT' | 'SIGKILL' | 'SIGTERM') =>
            await Promise.resolve(unheld('kill')),
        listen: async (_dir: number, _name: string, _mode: number) =>
            await Promise.resolve(unheld('listen')),
        named,
        random: drawn(world.seed),
        self: {
            executable: '/usr/local/bin/spwn',
            exit: (code: number): never => {
                for (const handle of releasing.splice(0).toReversed()) {
                    if ('fd' in handle) {
                        descriptors.close(handle.fd);
                    } else {
                        handle.listener.stop();
                    }
                }
                descriptors.closeAll();
                throw new RefusedError(`the emulated process ended with ${String(code)}`);
            },
            gid,
            held: () => unheld('the stream a process is held by'),
            pid: given.pid ?? 4242,
            releaseAtExit: (handle: Releasable) => {
                releasing.push(handle);
            },
            signalled: (_handler: (signal: 'SIGINT' | 'SIGTERM') => void) => () => undefined,
            uid: actor.uid,
        },
        spawn: async (_spawn: unknown) => await Promise.resolve(unheld('spawn')),
    };
}

export type EmulatedKernel = ReturnType<typeof emulatedKernel>;
