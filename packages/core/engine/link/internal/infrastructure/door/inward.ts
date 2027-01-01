import type { Duplex } from 'node:stream';
import type { Dialer } from 'ssh2';

import { unlessEnded } from '../../../../../kernel/confirmation/racing.ts';
import { bufferOf } from './ssh.ts';

// value: one connection a program of the guest opened on the socket of its door: its bytes read, nothing once it ended,
// what is written to it in order, and its end.
export type Inward = {
    readonly close: () => void;
    readonly drained: () => Promise<void>;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
};

// value: the most bytes that wait for one reader of a guest, and how long a connection closed with bytes waiting lingers.
const most = 4 * 1024 * 1024;
const linger = 5000;

// value: a connection as it stands: whether it is over, and the next thing that happens to it.
class Standing {
    over = false;
    #next = Promise.withResolvers<true>();

    readonly happened = (): void => {
        this.#next.resolve(true);
        this.#next = Promise.withResolvers<true>();
    };

    readonly ended = (): void => {
        this.over = true;
        this.happened();
    };

    async next(): Promise<void> {
        await this.#next.promise;
    }
}

// value: the next bytes of a connection, none once it is over.
async function pulled(channel: Duplex, standing: Standing): Promise<Uint8Array | undefined> {
    while (!standing.over) {
        const chunk: unknown = channel.read();
        if (chunk !== null) {
            return new Uint8Array(bufferOf(chunk));
        }
        await standing.next();
    }
    return undefined;
}

// invariant: a guest is never waited for without bound: nothing more of it is read than is asked for, the write that
// leaves more than `most` bytes unread ends its connection, and one closed is let go whatever the guest does, its
// unread bytes dropped, since a channel left unread is never freed.
export function inwardOver(channel: Duplex, lingers = linger): Inward {
    const standing = new Standing();
    const gone = (): void => {
        standing.ended();
        channel.destroy();
    };
    channel.on('readable', standing.happened);
    channel.on('end', standing.ended);
    channel.on('close', standing.ended);
    channel.on('error', gone);
    let closed = false;
    return {
        close: () => {
            if (closed) {
                return;
            }
            closed = true;
            standing.ended();
            channel.removeListener('readable', standing.happened);
            channel.resume();
            const cut = setTimeout(gone, lingers);
            channel.once('close', () => {
                clearTimeout(cut);
            });
            channel.end(gone);
        },
        drained: async () => {
            while (!standing.over && channel.writableLength > 0) {
                await standing.next();
            }
        },
        read: async () => await pulled(channel, standing),
        write: (bytes) => {
            if (closed || channel.destroyed) {
                return;
            }
            channel.write(bytes, standing.happened);
            if (channel.writableLength > most) {
                gone();
            }
        },
    };
}

// invariant: the guest's sshd is asked for one socket, at the path it is handed, and each connection made there comes
// back over this one connection of ours, told from those of the others by its path: no port opens, on the guest nor on
// this Mac. ssh2 refuses a connection of any path it did not ask for. What refuses the socket says no cause, so whoever asked reads it in the guest.
export async function listening(
    signal: AbortSignal,
    client: Dialer,
    path: string,
    take: (connection: Inward) => void,
): Promise<void> {
    client.on('unix connection', (asked, accept) => {
        if (asked.socketPath === path) {
            take(inwardOver(accept()));
        }
    });
    const { promise, reject, resolve } = Promise.withResolvers<true>();
    client.openssh_forwardInStreamLocal(path, (error) => {
        if (error === undefined) {
            resolve(true);
            return;
        }
        reject(error);
    });
    if ((await unlessEnded(signal, promise)) === undefined) {
        throw new Error('it was let go before its socket opened');
    }
}
