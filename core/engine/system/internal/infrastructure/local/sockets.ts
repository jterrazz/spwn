import { closeSync, constants as files, openSync } from 'node:fs';
import { constants as system } from 'node:os';

import type { Answer, Dialled, Listener } from '../../../contract/kernel.ts';
import type { Numbering } from './answered.ts';
import type { Door as Native } from './door.ts';
import { listened } from './listened.ts';

// value: what the sockets stand on: the door loaded, how a thrown error is numbered, and the move of the process to
// `/`.
export type Standing = {
    readonly native: Native;
    readonly numbered: Numbering['numbered'];
    readonly root: () => Answer<undefined>;
};

// value: the folder the process stands in, held by a descriptor, so that it can come back to it by that descriptor;
// nothing when it cannot be opened, as a folder its user may enter but not list cannot.
function here(): number | undefined {
    try {
        return openSync('.', files.O_RDONLY + files.O_DIRECTORY);
    } catch {
        return undefined;
    }
}

function rooted(numbered: Numbering['numbered']): Answer<undefined> {
    try {
        process.chdir('/');
        return { value: undefined };
    } catch (error) {
        return { errno: numbered(error) };
    }
}

// invariant: the process stands where `enter` puts it for the length of `act` alone, and is back where it stood when
// `act` ends, whatever it ends by; a folder it stood in that it cannot open, it cannot come back to by a descriptor,
// so it comes back to `/` instead, and acts all the same. `act` runs synchronously, so nothing else of the process
// sees it moved.
function inside<Value>(
    standing: Standing,
    enter: () => Answer<undefined>,
    act: () => Answer<Value>,
): Answer<Value> {
    const came = here();
    try {
        const entered = enter();
        if ('errno' in entered) {
            return entered;
        }
        try {
            return act();
        } finally {
            if (came === undefined) {
                standing.root();
            } else {
                standing.native.fchdir(came);
            }
        }
    } finally {
        if (came !== undefined) {
            closeSync(came);
        }
    }
}

// invariant: the mask is set to the socket's mode, the process enters the held folder, the socket is bound there by a
// bare name, and the folder and the mask are set back, with no `await` between, so no other code of the process ever
// runs while either is changed.
// value: a listener the runtime answered, which may also be let go with its name left where it is.
type Leavable = Listener & { readonly left: () => void };

function boundIn(standing: Standing, dir: number, name: string, mode: number): Answer<Leavable> {
    const before = process.umask(0o777 - (mode % 0o1000));
    try {
        return inside(
            standing,
            () => standing.native.fchdir(dir),
            () => {
                try {
                    return { value: listened(name) };
                } catch (error) {
                    return { errno: standing.numbered(error) };
                }
            },
        );
    } finally {
        process.umask(before);
    }
}

// invariant: a listener is always let go, and the runtime takes its bare name away in the folder the process stands
// in: in the held folder, or, when the process cannot enter it, in `/`, where no name of its user's is. When it can
// enter neither, the listener is let go with every name left where it is, never where the process stands: it accepts
// nothing more, and its socket is closed by the process's end.
export function kept(standing: Standing, dir: number, inner: Leavable): Listener {
    const stopped = (): Answer<undefined> => {
        inner.stop();
        return { value: undefined };
    };
    return {
        accept: async () => await inner.accept(),
        drained: async () => {
            await inner.drained();
        },
        stop: () => {
            const told = inside(standing, () => standing.native.fchdir(dir), stopped);
            if ('errno' in told && 'errno' in inside(standing, standing.root, stopped)) {
                inner.left();
            }
        },
    };
}

// value: a socket listened on at a bare name in the folder `dir` holds, once the door is loaded, as a listener whose
// letting go takes the name away in that folder.
export async function listening(
    native: Native | undefined,
    numbered: Numbering['numbered'],
    where: { readonly dir: number; readonly mode: number; readonly name: string },
): Promise<Answer<Listener>> {
    if (native === undefined) {
        return await Promise.resolve({ errno: system.errno.EBADF });
    }
    const standing = { native, numbered, root: () => rooted(numbered) };
    const told = boundIn(standing, where.dir, where.name, where.mode);
    return await Promise.resolve(
        'errno' in told ? told : { value: kept(standing, where.dir, told.value) },
    );
}

// value: a socket dialled: a connection its dialler ends, or the number for why not.
export async function dialled(
    numbered: Numbering['numbered'],
    path: string,
): Promise<Answer<Dialled>> {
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
        return { errno: numbered(error) };
    }
}
