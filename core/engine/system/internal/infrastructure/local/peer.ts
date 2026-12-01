import { constants, peercred } from './door.ts';
import type { Answer } from './door.ts';

// value: the user the peer of a local socket runs as, as the kernel says it, asked of the connection's own descriptor;
// a connection that holds none answers no user.
export function peer(connection: object): Answer<number> {
    const descriptor: unknown = Reflect.get(connection, 'fd');
    return typeof descriptor === 'number' ? peercred(descriptor) : { errno: constants.EBADF };
}
