import type { Readable, Writable } from 'node:stream';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { reach } from './network.ts';

// value: a host and a port as one address, the host bracketed when it is IPv6.
function joined(host: string, port: number): string {
    return host.includes(':') ? `[${host}]:${String(port)}` : `${host}:${String(port)}`;
}

// invariant: a session is carried between `input` and `output` and a machine's port 22 at the address handed, as bytes,
// both ways, until either side ends; it reads nothing of them, so the host key is the owner's ssh's to hold to the pin.
export async function carry(
    context: Context,
    address: string,
    input: Readable,
    output: Writable,
): Promise<void> {
    const socket = await reach(context, joined(address, 22));
    try {
        await new Promise<void>((resolve) => {
            const done = (): void => {
                context.signal.removeEventListener('abort', done);
                resolve();
            };
            context.signal.addEventListener('abort', done, { once: true });
            if (context.signal.aborted) {
                done();
                return;
            }
            input.pipe(socket);
            socket.pipe(output, { end: false });
            socket.once('close', done);
            socket.once('end', done);
        });
    } finally {
        input.unpipe(socket);
        socket.unpipe(output);
        socket.destroy();
    }
}
