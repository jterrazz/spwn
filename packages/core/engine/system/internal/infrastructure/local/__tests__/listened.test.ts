import { rmSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';

import { listened } from '../listened.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const mebibyte = 1024 * 1024;

// value: a connection that lingers 400 ms once closed, with 4 MiB written to a client that reads nothing.
async function unread() {
    const folder = temporaryFolder('spwn-linger');
    const path = join(folder, 'l.sock');
    const listener = listened(path, { linger: 400, most: 64 * mebibyte });
    const client = createConnection({ allowHalfOpen: true, path });
    client.on('error', () => undefined);
    client.pause();
    const connection = await listener.accept();
    if (connection === undefined) {
        throw new Error('the listener accepted nothing');
    }
    connection.write(new Uint8Array(4 * mebibyte));
    return {
        client,
        connection,
        left: () => {
            client.destroy();
            listener.stop();
            rmSync(folder, { force: true, recursive: true });
        },
    };
}

// value: whether a connection settles within a time, in milliseconds.
async function settles(over: Promise<unknown>, within: number): Promise<boolean> {
    const settled = async (): Promise<boolean> => {
        await over;
        return true;
    };
    const late = async (): Promise<boolean> => {
        await Bun.sleep(within);
        return false;
    };
    return await Promise.race([settled(), late()]);
}

// invariant: what waits for a client that does not read holds its connection until its linger cuts it, and no longer,
// so its program is counted for it and has its share back though it never closes.
describe('listened', () => {
    test('a closed connection nobody reads is held for its linger, then cut', async () => {
        // Given - a client that reads nothing of what was written to it
        const { connection, left } = await unread();

        // When - its connection is closed
        connection.close();
        const over = connection.settled();
        const early = [await settles(over, 100), connection.waiting() > 0];
        const late = [await settles(over, 3000), connection.waiting() > 0];
        left();

        // Then - it was held with what waited, then cut with nothing left
        expect([early, late]).toStrictEqual([
            [false, true],
            [true, false],
        ]);
    });

    test('a client that only stopped sending is still held for what waits, then let go', async () => {
        // Given - a client that reads nothing, and stops sending
        const { client, connection, left } = await unread();
        client.end();

        // When - its reads end, and its connection is closed
        const read = await connection.read();
        const held = connection.waiting() > 0;
        connection.close();
        const over = await settles(connection.settled(), 3000);
        const waiting = connection.waiting();
        left();

        // Then - the end of its sending let go of nothing, and the end of the connection of all of it
        expect([read, held, over, waiting]).toStrictEqual([undefined, true, true, 0]);
    });

    test('a call that waits for its reader goes on once it took everything, or once it is cut', async () => {
        // Given - a client that reads nothing, and one held the same way
        const first = await unread();
        const second = await unread();
        const drained = [first, second].map(async ({ connection }) => await connection.drained?.());
        const early = await settles(Promise.race(drained), 100);

        // When - one reads, and the other is cut
        first.client.resume();
        second.connection.cut();
        const late = await settles(Promise.all(drained), 3000);
        first.connection.cut();
        first.left();
        second.left();

        // Then - neither went on before, and both did after
        expect([early, late]).toStrictEqual([false, true]);
    });
});
