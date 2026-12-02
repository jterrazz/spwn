import { closeSync, constants as files, openSync } from 'node:fs';
import { constants as system } from 'node:os';

import type { Answer, Dialled, Kernel, Listener, Releasable } from '../../../contract/kernel.ts';
import { errnoOf } from './answered.ts';
import type { Door as Native } from './door.ts';
import { listened } from './listened.ts';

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

// invariant: the mask is set to the socket's mode, the process enters the held folder, the socket is bound there by a
// bare name, and the folder and the mask are set back, with no `await` between, so no other code of the process ever
// runs while either is changed.
function boundIn(native: Native, dir: number, name: string, mode: number): Answer<Listener> {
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
}

function kept(
    native: Native,
    dir: number,
    inner: Listener,
    forget: (handle: Releasable) => void,
): Listener {
    let stopped = false;
    const listener: Listener = {
        accept: async () => await inner.accept(),
        stop: () => {
            if (stopped) {
                return;
            }
            stopped = true;
            forget({ listener });
            inside(native, dir, () => {
                inner.stop();
                return { value: undefined };
            });
        },
    };
    return listener;
}

// value: a socket listened on at a bare name in the folder `dir` holds, once the door is loaded, as a listener whose
// letting go takes the name away in that folder and leaves the list of what the process lets go at its end.
export async function listening(
    native: Native | undefined,
    where: { readonly dir: number; readonly mode: number; readonly name: string },
    forget: (handle: Releasable) => void,
): Promise<Answer<Listener>> {
    if (native === undefined) {
        return await Promise.resolve({ errno: system.errno.EBADF });
    }
    const told = boundIn(native, where.dir, where.name, where.mode);
    return await Promise.resolve(
        'errno' in told ? told : { value: kept(native, where.dir, told.value, forget) },
    );
}

async function connected(path: string): Promise<Answer<Dialled>> {
    try {
        const connection = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        return {
            value: {
                end: () => {
                    connection.end();
                },
            },
        };
    } catch (error) {
        return { errno: errnoOf(error) };
    }
}

async function timedOut(bound: number): Promise<Answer<Dialled>> {
    await Bun.sleep(bound);
    return { errno: system.errno.ETIMEDOUT };
}

// value: a socket dialled: a connection its dialler ends, or the system's number for why not; with a bound, the number
// of a time out once the bound passes first.
export const dialled: Kernel['dial'] = async (path, bound) =>
    bound === undefined
        ? await connected(path)
        : await Promise.race([connected(path), timedOut(bound)]);
