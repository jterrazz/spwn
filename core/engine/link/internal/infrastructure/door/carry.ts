import type { Readable, Writable } from 'node:stream';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { reach } from './network.ts';

function joined(address: string): string {
    return address.includes(':') ? `[${address}]:22` : `${address}:22`;
}

// invariant: a session is carried between in and out and a machine's port 22 at the address handed, as bytes, both
// ways, until either side ends; it reads nothing of them, so the host key is the owner's ssh's to hold to the pin.
export async function carry(context: Context, address: string, input: Readable, output: Writable): Promise<void> {
    const conn = await reach(context, joined(address));
    await new Promise<void>((resolve) => {
        const done = (): void => {
            context.signal.removeEventListener('abort', done);
            conn.destroy();
            resolve();
        };
        context.signal.addEventListener('abort', done, { once: true });
        input.pipe(conn);
        conn.on('data', (chunk: Buffer) => {
            output.write(chunk);
        });
        conn.on('end', done);
        conn.on('close', done);
        conn.on('error', done);
    });
}
