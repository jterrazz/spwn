import { randomBytes } from 'node:crypto';
import { closeSync } from 'node:fs';

import type { Boot, Kernel, KernelSelf, Listener, Releasable } from '../../../contract/kernel.ts';
import { counted } from '../../application/counted.ts';
import { Counts } from '../../domain/counts.ts';
import { numbering, settled } from './answered.ts';
import type { Numbering } from './answered.ts';
import { clock } from './clock.ts';
import { fixed } from './digest.ts' with { type: 'macro' };
import { carried, loaded } from './door.ts';
import type { Door as Native } from './door.ts';
import { described, filed } from './filed.ts';
import { descriptor } from './holding.ts';
import { promised } from './promised.ts';
import { dialled, listening } from './sockets.ts';
import { killed, spawned, terminal } from './spawned.ts';
import { shown, signalled, standard, typed } from './standard.ts';

// invariant: the real kernel: the verbs before the door over `node:fs`, the door this program carries loaded through
// `door.ts`, the sockets over Bun, the clock, randomness and the process. Every verb runs its system call at once and
// answers a promise settled with it. A change of the process's mask or folder happens only inside `listen` and inside
// a listener's letting go, set and set back with no `await` between, so no other code of the process ever runs while
// it is changed; a folder it cannot open to come back to leaves it at `/` (`sockets.ts`).

// value: how the process ends with its code: the composition root of a program gives it, as it is the one place that
// may end a process.
export type Ending = (code: number) => never;

// invariant: the program carries the digest its build fixed for the guard of the system it was built for, and no
// other: the bundler takes the branch of its target alone. The child of a plan holds the guard's bytes to it before
// each step it runs as root.
export function guardDigest(): string {
    return process.platform === 'darwin'
        ? fixed('darwin-arm64', 'supervise')
        : fixed('linux-arm64', 'supervise');
}

function release(handle: Releasable): void {
    if ('listener' in handle) {
        handle.listener.stop();
        return;
    }
    try {
        closeSync(handle.fd);
    } catch {
        return;
    }
}

function dropped(releasing: Releasable[], held: (handle: Releasable) => boolean): void {
    const at = releasing.findIndex(held);
    if (at !== -1) {
        releasing.splice(at, 1);
    }
}

// value: a listener that leaves the list of what the exit lets go once its owner lets it go, so that an exit never
// lets it go again, in a folder its descriptor may no longer name.
function forgotten(releasing: Releasable[], inner: Listener): Listener {
    const listener: Listener = {
        accept: async () => await inner.accept(),
        drained: async () => {
            await inner.drained();
        },
        stop: () => {
            dropped(releasing, (each) => 'listener' in each && each.listener === listener);
            inner.stop();
        },
    };
    return listener;
}

// value: the door once it is loaded, how a thrown error is numbered, for every verb of this kernel, and the
// descriptors open to append, which no write at a place is made through.
type Loading = {
    readonly appending: Set<number>;
    native: Native | undefined;
    readonly numbered: Numbering['numbered'];
};

function booted(loading: Loading, closed: (fd: number) => void): Boot {
    const { appending, numbered } = loading;
    return {
        ...filed(closed, numbered),
        ...described(numbered, appending),
        carried: async () => await settled(numbered, carried),
        load: async (fd, path) => {
            const told = loaded(fd, path);
            if ('door' in told) {
                loading.native = told.door;
                return await Promise.resolve({
                    door: promised(told.door, closed, numbered, appending),
                });
            }
            return await Promise.resolve(
                'thrown' in told ? { errno: numbered(told.thrown) } : told,
            );
        },
    };
}

function processed(
    releasing: Releasable[],
    ending: Ending,
    numbered: Numbering['numbered'],
): KernelSelf {
    return {
        executable: process.execPath,
        exit: (code) => {
            for (const handle of releasing.splice(0).toReversed()) {
                release(handle);
            }
            return ending(code);
        },
        gid: process.getgid?.() ?? -1,
        held: () => descriptor(0),
        pid: process.pid,
        releaseAtExit: (handle) => {
            releasing.push(handle);
        },
        shown: (bytes) => shown(numbered, bytes),
        signalled,
        standard: () => standard(numbered),
        typed: async () => await typed(numbered),
        uid: process.getuid?.() ?? -1,
    };
}

// value: what this process asked of its real kernel since it started, by reason.
export const counts = new Counts();

export function realKernel(ending: Ending): Kernel {
    const releasing: Releasable[] = [];
    const { named, numbered } = numbering();
    const loading: Loading = { appending: new Set(), native: undefined, numbered };
    const kernel: Kernel = {
        boot: booted(loading, (fd) => {
            loading.appending.delete(fd);
            dropped(releasing, (each) => 'fd' in each && each.fd === fd);
        }),
        clock,
        dial: async (path) => await dialled(numbered, path),
        isatty: async (fd) => await terminal(fd),
        kill: async (pid, signal) => await killed(numbered, pid, signal),
        listen: async (dir, name, mode) => {
            const told = await listening(loading.native, numbered, { dir, mode, name });
            return 'errno' in told ? told : { value: forgotten(releasing, told.value) };
        },
        named,
        random: (count) => new Uint8Array(randomBytes(count)),
        self: processed(releasing, ending, numbered),
        spawn: async (spawn) => await spawned(numbered, spawn),
    };
    return counted(kernel, counts);
}
