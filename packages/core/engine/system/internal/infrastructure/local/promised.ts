import { closeSync } from 'node:fs';

import type { Answer, Door, Stat } from '../../../contract/kernel.ts';
import { done, kindOf } from './answered.ts';
import type { Numbering } from './answered.ts';
import type { Door as Native, Stat as Said } from './door.ts';
import { promisedEnclave } from './enclave.ts';
import { promisedKeychain } from './keychain.ts';

// value: whether a flag is among the flags given, each flag one bit of the number.
function holds(flags: number, flag: number): boolean {
    return Math.floor(flags / flag) % 2 === 1;
}

// value: what the door says of a file, with the kind its mode holds.
function kinded(told: Answer<Said>): Answer<Stat> {
    return 'errno' in told ? told : { value: { ...told.value, kind: kindOf(told.value.mode) } };
}

// value: a descriptor answered, added to `appending` when it appends.
function kept(appending: Set<number>, told: Answer<number>, appends: boolean): Answer<number> {
    if (appends && 'value' in told) {
        appending.add(told.value);
    }
    return told;
}

// value: what a verb says of the socket under a connection the runtime handed; one that holds no descriptor has none.
function asked(
    { EBADF }: Native['constants'],
    connection: object,
    verb: (socket: number) => ReturnType<Native['peercred']>,
): ReturnType<Native['peercred']> {
    const descriptor: unknown = Reflect.get(connection, 'fd');
    return typeof descriptor === 'number' ? verb(descriptor) : { errno: EBADF };
}

// value: the door handed as promises, each verb run at once; a descriptor closed through it is told to `closed` first,
// so that the process does not let it go again at its end. A descriptor opened to append, and every copy of one, is
// added to `appending`, which `closed` forgets.
export function promised(
    native: Native,
    closed: (fd: number) => void,
    numbered: Numbering['numbered'],
    appending: Set<number>,
): Door {
    const { constants } = native;
    return {
        close: async (fd) => {
            closed(fd);
            return await done(numbered, () => {
                closeSync(fd);
            });
        },
        constants,
        dup: async (fd) =>
            await Promise.resolve(kept(appending, native.dup(fd), appending.has(fd))),
        enclave: promisedEnclave(native.enclave),
        fchmodat: async (dir, name, mode) =>
            await Promise.resolve(native.fchmodat(dir, name, mode)),
        carry: async (from, to) => await Promise.resolve(native.carry(from, to)),
        marks: async (fd) => await Promise.resolve(native.marks(fd)),
        writer: async (fd) => await Promise.resolve(native.writer(fd)),
        field: native.field,
        flock: async (fd, operation) => await Promise.resolve(native.flock(fd, operation)),
        fstatat: async (dir, path, flags) =>
            await Promise.resolve(kinded(native.fstatat(dir, path, flags))),
        getpgid: async (pid) => await Promise.resolve(native.getpgid(pid)),
        getpwuid: async () => await Promise.resolve(native.getpwuid()),
        getsid: async (pid) => await Promise.resolve(native.getsid(pid)),
        keychain: promisedKeychain(native.keychain),
        linkat: async (dir, from, to) => await Promise.resolve(native.linkat(dir, from, to)),
        mkdirat: async (dir, name, mode) => await Promise.resolve(native.mkdirat(dir, name, mode)),
        openat: async (dir, name, flags, mode) =>
            await Promise.resolve(
                kept(
                    appending,
                    native.openat(dir, name, flags, mode),
                    holds(flags, constants.O_APPEND),
                ),
            ),
        peercred: async (connection) =>
            await Promise.resolve(asked(constants, connection, native.peercred)),
        peerpid: async (connection) =>
            await Promise.resolve(asked(constants, connection, native.peerpid)),
        readdir: async (fd) => await Promise.resolve(native.readdir(fd)),
        readlinkat: async (dir, name) => await Promise.resolve(native.readlinkat(dir, name)),
        renameat: async (dir, from, to, flags) =>
            await Promise.resolve(native.renameat(dir, from, to, flags)),
        symlinkat: async (dir, name, target) =>
            await Promise.resolve(native.symlinkat(dir, name, target)),
        ahead: async (fd) => await Promise.resolve(native.ahead(fd)),
        unlinkat: async (dir, name, flags) =>
            await Promise.resolve(native.unlinkat(dir, name, flags)),
    };
}
