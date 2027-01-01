import type { Socket } from 'node:net';
import type { Readable, Writable } from 'node:stream';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { reach } from './network.ts';

// value: a host and a port as one address, the host bracketed when it is IPv6.
function joined(host: string, port: number): string {
    return host.includes(':') ? `[${host}]:${String(port)}` : `${host}:${String(port)}`;
}

// invariant: a session is carried between `input` and `output` and a socket, as bytes, both ways, until either side
// ends or errors, a peer reset included; it reads nothing of them, so the host key is the owner's ssh's to hold to the
// pin. The listeners it adds are removed when it ends.
export async function carried(
    context: Context,
    socket: Socket,
    input: Readable,
    output: Writable,
): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const done = (): void => {
        resolve(undefined);
    };
    try {
        context.signal.addEventListener('abort', done, { once: true });
        if (!context.signal.aborted) {
            input.pipe(socket);
            socket.pipe(output, { end: false });
            socket.once('close', done);
            socket.once('end', done);
            socket.on('error', done);
            input.on('error', done);
        }
        if (context.signal.aborted) {
            done();
        }
        await promise;
    } finally {
        context.signal.removeEventListener('abort', done);
        socket.off('error', done);
        input.off('error', done);
        input.unpipe(socket);
        socket.unpipe(output);
        socket.destroy();
    }
}

// value: how long a quiet connection waits before the system asks whether the machine is still there, in milliseconds.
const quiet = 30_000;

// value: a connection to a machine's port 22 at the address handed, which ends by itself once the machine is gone.
export async function sshd(context: Context, address: string): Promise<Socket> {
    const socket = await reach(context, joined(address, 22));
    return socket.setKeepAlive(true, quiet).setNoDelay(true);
}

// invariant: a session is carried between `input` and `output` and a machine's port 22 at the address handed.
export async function carry(
    context: Context,
    address: string,
    input: Readable,
    output: Writable,
): Promise<void> {
    const socket = await reach(context, joined(address, 22));
    await carried(context, socket, input, output);
}
