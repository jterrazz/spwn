import { createHash } from 'node:crypto';

import { RefusalError } from '../fs/refusal.ts';
import { groupOf } from '../processes/signals.ts';
import type { Own } from '../processes/signals.ts';
import type { Sockets } from '../processes/sockets.ts';
import type { Processes } from '../processes/table.ts';
import { unheld } from './answers.ts';
import type { Answers } from './answers.ts';
import { fchmodat } from './chmod.ts';
import { mkdirat, readdir, unlinkat } from './folders.ts';
import { linkat, readlinkat, symlinkat } from './links.ts';
import { fstatat, openat } from './open.ts';
import { renameat } from './rename.ts';
import type { Doorway } from './way.ts';

// value: an account the machine's list of users holds: its name and its home.
export interface Account {
    readonly home: string;
    readonly name: string;
}

// value: what the machine tells the kernel of the bin: the account of a user, and the seed of its draws.
export interface Bin {
    readonly account: (uid: number) => Account | undefined;
    readonly processes: Processes;
    readonly seed: number;
    readonly sockets: Sockets;
}

// value: the bytes the emulated door is, which the machine's kernel loads and no other.
export const doorBytes = new TextEncoder().encode('the emulated door of @spwn/test/double\n');

export const doorDigest = createHash('sha256').update(doorBytes).digest('hex');

// value: the keychain's acts of the emulated door: the emulated machine holds no keychain, so every act answers
// errSecUnimplemented, as the real door does on Linux.
const unimplemented = { status: -4 } as const;

const keychain = {
    add: async (_path: string, _item: string, _value: Uint8Array) =>
        await Promise.resolve(unimplemented),
    delete: async (_path: string, _item: string) => await Promise.resolve(unimplemented),
    forget: async (_path: string) => await Promise.resolve(unimplemented),
    holds: async (_path: string, _item: string) => await Promise.resolve(unimplemented),
    keep: async (_path: string, _item: string, _value: Uint8Array) =>
        await Promise.resolve(unimplemented),
    read: async (_path: string, _item: string) => await Promise.resolve(unimplemented),
};

// value: the enclave's acts of the emulated door: the emulated machine holds no enclave and shows no sheet, so every
// act of a key answers errSecUnimplemented and nobody is there to ask, as the real door does on Linux.
const nobody: 'absent' | 'accepted' | 'declined' = 'absent';

const enclave = {
    ask: async (_reason: string) => await Promise.resolve(nobody),
    create: async () => await Promise.resolve(unimplemented),
    public: async (_wrapping: Uint8Array) => await Promise.resolve(unimplemented),
    sign: async (_wrapping: Uint8Array, _message: Uint8Array) =>
        await Promise.resolve(unimplemented),
};

// value: the hidden field of the emulated door: the emulated machine has no console, so it can show none and answers
// errSecUnimplemented, as the real door does on Linux.
const field = {
    available: async () => await Promise.resolve(false),
    typed: async (_reason: string) => await Promise.resolve(unimplemented),
};

// value: the door's verbs that name files in a folder, each answered as a promise through a branch named by its verb.
function namesOf(way: Doorway, { answered, done }: Answers) {
    return {
        fchmodat: async (dir: number, name: string, mode: number) =>
            await done('fchmodat', () => {
                fchmodat(way, dir, name, mode);
            }),
        fstatat: async (dir: number, path: string, flags: number) =>
            await answered('fstatat', () => fstatat(way, dir, path, flags)),
        linkat: async (dir: number, from: string, to: string) =>
            await done('linkat', () => {
                linkat(way, dir, [from, to]);
            }),
        mkdirat: async (dir: number, name: string, mode: number) =>
            await done('mkdirat', () => {
                mkdirat(way, dir, name, mode);
            }),
        readdir: async (fd: number) => await answered('readdir', () => readdir(way, fd)),
        readlinkat: async (dir: number, name: string) =>
            await answered('readlinkat', () => readlinkat(way, dir, name)),
        renameat: async (dir: number, from: string, to: string, flags: number) =>
            await done('renameat', () => {
                renameat(way, dir, [from, to], flags);
            }),
        symlinkat: async (dir: number, name: string, target: string) =>
            await done('symlinkat', () => {
                symlinkat(way, dir, name, target);
            }),
        unlinkat: async (dir: number, name: string, flags: number) =>
            await done('unlinkat', () => {
                unlinkat(way, dir, name, flags);
            }),
    };
}

// value: the verbs of the emulated door, each answered as a promise over the process's files and descriptors.
export function doorOf(
    way: Doorway,
    answers: Answers,
    bin: Bin & { readonly own: Own },
    closed: (fd: number) => void,
) {
    const { answered, carried, done } = answers;
    const { actor, descriptors } = way;
    return {
        ...namesOf(way, answers),
        close: async (fd: number) =>
            await done('close', () => {
                closed(fd);
            }),
        constants: way.numbers,
        dup: async (fd: number) => await answered('dup', () => descriptors.dup(fd)),
        flock: async (fd: number, operation: number) =>
            await done('flock', () => {
                descriptors.flock(fd, operation);
            }),
        getpgid: async (pid: number) =>
            await carried(() => groupOf(bin.processes, bin.own, pid, 'pgid')),
        getpwuid: async () =>
            await answered('getpwuid', () => {
                const account = bin.account(actor.uid);
                if (account === undefined) {
                    throw new RefusalError('ENOENT');
                }
                return account;
            }),
        getsid: async (pid: number) =>
            await carried(() => groupOf(bin.processes, bin.own, pid, 'sid')),
        enclave,
        field,
        keychain,
        openat: async (dir: number, name: string, flags: number, mode: number) =>
            await answered('openat', () => openat(way, dir, name, { flags, mode })),
        tcflush: async (_fd: number) => await Promise.resolve(unheld('tcflush')),
        peercred: async (_connection: object) => await Promise.resolve(unheld('peercred')),
        peerpid: async (_connection: object) => await Promise.resolve(unheld('peerpid')),
    };
}
