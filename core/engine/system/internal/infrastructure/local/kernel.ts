import { randomBytes } from 'node:crypto';
import { closeSync } from 'node:fs';

import type {
    Boot,
    Kernel,
    KernelClock,
    KernelSelf,
    Releasable,
    Signal,
} from '../../../contract/kernel.ts';
import { errnoOf, named, settled } from './answered.ts';
import { carried, loaded } from './door.ts';
import type { Door as Native } from './door.ts';
import { filed } from './filed.ts';
import { promised } from './promised.ts';
import { dialled, listening } from './sockets.ts';

// invariant: the real kernel: the verbs before the door over `node:fs`, the door this program carries loaded through
// `door.ts`, the sockets over Bun, the clock, randomness and the process. Every verb runs its system call at once and
// answers a promise settled with it. A change of the process's mask or folder happens only inside `listen` and inside
// a listener's letting go, set and set back with no `await` between, so no other code of the process ever runs while
// it is changed.

// value: how the process ends with its code: the composition root of a program gives it, as it is the one place that
// may end a process.
export type Ending = (code: number) => never;

function same(one: Releasable, other: Releasable): boolean {
    if ('fd' in one) {
        return 'fd' in other && one.fd === other.fd;
    }
    return 'listener' in other && one.listener === other.listener;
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

function dropped(releasing: Releasable[], handle: Releasable): void {
    const at = releasing.findIndex((each) => same(each, handle));
    if (at !== -1) {
        releasing.splice(at, 1);
    }
}

type Loading = { native: Native | undefined };

function booted(loading: Loading, closed: (fd: number) => void): Boot {
    return {
        ...filed(closed),
        carried: async () => await settled(carried),
        load: async (fd, path) => {
            const told = loaded(fd, path);
            if ('door' in told) {
                loading.native = told.door;
                return await Promise.resolve({ door: promised(told.door, closed) });
            }
            return await Promise.resolve(
                'code' in told ? { errno: errnoOf({ code: told.code }) } : told,
            );
        },
    };
}

const clock: KernelClock = {
    monotonic: () => performance.now(),
    now: () => Date.now(),
    timer: async (at) => {
        await Bun.sleep(Math.max(0, at - Date.now()));
    },
};

function processed(releasing: Releasable[], ending: Ending): KernelSelf {
    const signals: readonly Signal[] = ['SIGTERM', 'SIGINT'];
    return {
        exit: (code) => {
            for (const handle of releasing.splice(0).toReversed()) {
                release(handle);
            }
            return ending(code);
        },
        gid: process.getgid?.() ?? -1,
        pid: process.pid,
        releaseAtExit: (handle) => {
            releasing.push(handle);
        },
        signalled: (handler) => {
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
    };
}

export function realKernel(ending: Ending): Kernel {
    const releasing: Releasable[] = [];
    const loading: Loading = { native: undefined };
    const forget = (handle: Releasable): void => {
        dropped(releasing, handle);
    };
    return {
        boot: booted(loading, (fd) => {
            forget({ fd });
        }),
        clock,
        dial: dialled,
        listen: async (dir, name, mode) =>
            await listening(loading.native, { dir, mode, name }, forget),
        named,
        random: (count) => new Uint8Array(randomBytes(count)),
        self: processed(releasing, ending),
    };
}
