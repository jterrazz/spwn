import type { Held, Identity } from '@spwn/core/engine/system/contract';
import { socket as socketName } from '@spwn/core/kernel/configuration/place';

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
