import { Duplex } from 'node:stream';

import type { Connection } from '../../../../../kernel/command/lines.ts';

async function pulled(stream: Duplex, connection: Connection): Promise<void> {
    try {
        const bytes = await connection.read();
        stream.push(bytes === undefined ? null : Buffer.from(bytes));
    } catch (error) {
        stream.destroy(error instanceof Error ? error : new Error(String(error)));
    }
}

// invariant: a connection the engine took is read as a stream as its asker writes it, each read waiting for the next
// bytes, and its end is the stream's end; what the stream writes is written to the connection as it comes.
export function streamOf(connection: Connection): Duplex {
    return new Duplex({
        read() {
            void pulled(this, connection);
        },
        write(chunk: Uint8Array, _encoding, done) {
            connection.write(chunk);
            done();
        },
    });
}
