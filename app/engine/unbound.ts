import type { Held, Identity, Listener, Local } from '@spwn/core/engine/system/contract';
import { socket as socketName } from '@spwn/core/kernel/configuration/place';
import type { FailureError } from '@spwn/core/kernel/failure/failure';

import { answers } from './answers.ts';
import { held, unplaced } from './modes.ts';

// value: the socket bound, its listener and what it is, or the failure that refused it.
export type Bound =
    | { readonly listener: Listener; readonly made: Identity }
    | { readonly refused: FailureError };

// invariant: nothing is left at the socket's place once this answers nothing: a socket that answers, or does not
// within the dial's bound, is another engine's; on no answer, a socket there is removed through the held folder,
// and anything else is refused and left as it is.
export async function stale(
    socket: string,
    folder: Held,
    local: Local,
): Promise<FailureError | undefined> {
    if (await answers(socket, { dial: local.dial, wait: local.wait })) {
        return held.of(socket);
    }
    if ((await folder.socket(socketName)) !== undefined) {
        await folder.remove(socketName);
        return undefined;
    }
    return (await folder.at(socket)) === undefined
        ? undefined
        : unplaced.of(`${socket}: not a socket`);
}

export function same(one: Identity, other: Identity): boolean {
    return one.dev === other.dev && one.ino === other.ino;
}

// invariant: the socket is removed through the held folder only while what lies at its name is still the one bound,
// then let go. The runtime removes whatever lies at the bare name when it lets a socket go, here and when `serve`
// stops the listener on the engine's end, so a socket is let go only under the lock of its place, in the held folder:
// no other engine can take that lock meanwhile to bind there, and no one else may write in that folder.
export async function unbound(
    folder: Held,
    listener: { readonly stop: () => void },
    made: Identity,
): Promise<void> {
    const left = await folder.socket(socketName);
    if (left !== undefined && same(left, made)) {
        await folder.remove(socketName);
    }
    listener.stop();
}
