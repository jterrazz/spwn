import type { Socket } from 'node:net';
import { Client, Server } from 'ssh2';
import type { Connection, Dialer } from 'ssh2';

import { algorithms, parsedOf, signing } from '../../key.ts';
import type { Held } from './held.ts';
import { pair } from './held.ts';

// value: what the proof saw of ssh2's server: the errors its connection raised, how many times its key exchange was
// finished after the first, and how many times its host key signed.
export type Probe = {
    readonly errors: string[];
    finished: number;
    signs: number;
};

function protocolOf(connection: Connection): object {
    const protocol: unknown = Reflect.get(connection, '_protocol');
    if (typeof protocol !== 'object' || protocol === null) {
        throw new TypeError('the connection holds no protocol');
    }
    return protocol;
}

// value: the key exchange the protocol runs now, whose `finish` the proof counts the calls of.
function counted(connection: Connection, probe: Probe): void {
    const kex: unknown = Reflect.get(protocolOf(connection), '_kex');
    const finish: unknown =
        typeof kex === 'object' && kex !== null ? Reflect.get(kex, 'finish') : 0;
    if (typeof kex !== 'object' || kex === null || typeof finish !== 'function') {
        throw new TypeError('the protocol runs no key exchange');
    }
    Reflect.set(kex, 'finish', (...asked: unknown[]): unknown => {
        probe.finished += 1;
        const finished: unknown = Reflect.apply(finish, kex, asked);
        return finished;
    });
}

// value: ssh2's own server, with the device key as its host key and a signature the proof gives by a Promise, so the
// patch's `signLater` is met alone, with none of the door around it; `closed` answers once that server saw its
// connection close, the moment ssh2 cleans up its protocol.
export async function served(
    held: Held,
    signature: () => Promise<unknown>,
): Promise<{ client: Dialer; closed: Promise<void>; near: Socket; probe: Probe }> {
    const probe: Probe = { errors: [], finished: 0, signs: 0 };
    const server: Connection[] = [];
    const [near, far] = await pair();
    const listener = new Server({
        algorithms: algorithms(signing()),
        hostKeys: [
            {
                key: Object.assign(parsedOf(held.line), {
                    getPrivatePEM: (): string => 'held by the proof',
                    sign: async (): Promise<unknown> => {
                        probe.signs += 1;
                        const [connection] = server;
                        if (connection !== undefined) {
                            counted(connection, probe);
                        }
                        return await signature();
                    },
                }),
            },
        ],
        ident: 'spwn',
    });
    const closed = new Promise<void>((resolve) => {
        listener.on('connection', (connection) => {
            server.push(connection);
            connection.on('error', (error) => {
                probe.errors.push(error.message);
            });
            connection.on('close', () => {
                resolve();
            });
        });
    });
    listener.injectSocket(far);
    const client = new Client();
    client.on('error', () => undefined);
    client.connect({
        algorithms: algorithms(signing()),
        authHandler: [],
        hostVerifier: () => true,
        readyTimeout: 10_000,
        sock: near,
        username: 'spwn',
    });
    return { client, closed, near, probe };
}
