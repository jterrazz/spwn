import { connect, createServer, isIP } from 'node:net';
import type { Server, Socket } from 'node:net';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { answer } from './door.ts';
import type { Door } from './door.ts';
import { Started } from './started.ts';
import { handshake } from './wire.ts';

// value: an address as `host:port`, the host bracketed when it is IPv6.
function split(address: string): { readonly host: string; readonly port: number } {
    const match = /^(?:\[(?<six>[^\]]*)\]|(?<host>[^:]*)):(?<port>\d+)$/u.exec(address);
    const port = Number(match?.groups?.port);
    if (match === null || !Number.isInteger(port) || port > 65_535) {
        throw new Error(`address ${address}: missing port in address`);
    }
    return { host: match.groups?.six ?? match.groups?.host ?? '', port };
}

function unspecified(host: string): boolean {
    return isIP(host) !== 0 && (/^0+(?:\.0+){3}$/u.test(host) || /^[0:]+$/u.test(host));
}

// invariant: the door listens on the one address it is given, never on every address of this Mac: an address that
// names no host, or the host of every address, is refused before anything listens.
export async function listen(address: string): Promise<Server> {
    const { host, port } = split(address);
    if (host === '' || unspecified(host)) {
        throw new Error(
            `the link listens on one address of this Mac, never on every one: ${address}`,
        );
    }
    const server = createServer();
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen({ host, port }, () => {
            server.off('error', reject);
            resolve();
        });
    });
    return server;
}

// value: one connection answered on its own: its refusal is that connection's end, and the door goes on.
async function served(door: Door, context: Context, socket: Socket): Promise<void> {
    try {
        await answer(door, context, socket);
    } catch {
        socket.destroy();
    }
}

// invariant: the door answers every connection to its address, each on its own, until the context ends, which closes
// the listener.
export async function open(door: Door, context: Context, address: string): Promise<void> {
    const server = await listen(address);
    const started = new Started();
    try {
        await new Promise<void>((resolve, reject) => {
            server.on('connection', (socket: Socket) => {
                started.hold(served(door, context, socket));
            });
            server.on('error', reject);
            const stop = (): void => {
                server.close(() => {
                    resolve();
                });
            };
            if (context.signal.aborted) {
                stop();
                return;
            }
            context.signal.addEventListener('abort', stop, { once: true });
        });
    } finally {
        await started.settled();
    }
}

// value: a connection to a far Mac's door, at the address given, given up after the handshake's time.
export async function reach(context: Context, address: string): Promise<Socket> {
    const { host, port } = split(address);
    return await new Promise((resolve, reject) => {
        const socket = connect({ host, port, timeout: handshake });
        const fail = (error: Error): void => {
            socket.destroy();
            reject(error);
        };
        const cut = (): void => {
            fail(new Error(`dial tcp ${address}: the context ended`));
        };
        context.signal.addEventListener('abort', cut, { once: true });
        socket.once('timeout', () => {
            fail(new Error(`dial tcp ${address}: i/o timeout`));
        });
        socket.once('error', fail);
        socket.once('connect', () => {
            context.signal.removeEventListener('abort', cut);
            socket.setTimeout(0);
            socket.off('error', fail);
            resolve(socket);
        });
    });
}
