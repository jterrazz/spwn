import {
    closeSync,
    constants,
    mkdirSync,
    openSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';

import { listened } from '../listened.ts';
import { kept } from '../sockets.ts';
import { loadedDoor } from './__setup__/door.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const mebibyte = 1024 * 1024;

// value: a wait of at most a second for what the client was handed to reach what the proof asks.
async function reached(got: { readonly bytes: number }, wanted: number): Promise<void> {
    for (let tries = 0; tries < 500; tries += 1) {
        if (got.bytes >= wanted) {
            return;
        }
        await Bun.sleep(2);
    }
}

onGuest('sockets', () => {
    afterEach(settled);

    test('a listener let go where neither its folder nor `/` can be entered stops, and leaves every name alone', async () => {
        // Given - a socket in its folder, the process where a file has its name, and no folder to enter at its end
        const { door, state } = loadedDoor(temporaryFolder);
        const held = join(state, 'held');
        const standing = join(state, 'standing');
        mkdirSync(held);
        mkdirSync(standing);
        writeFileSync(join(standing, 's.sock'), 'theirs');
        process.chdir(held);
        const inner = listened('s.sock');
        process.chdir(standing);
        const dir = openSync(held, constants.O_RDONLY + constants.O_DIRECTORY);
        const refused = { errno: 13 };
        const listener = kept(
            {
                native: { ...door, fchdir: (fd) => (fd === dir ? refused : door.fchdir(fd)) },
                numbered: () => 13,
                root: () => refused,
            },
            dir,
            inner,
        );
        const waiting = listener.accept();

        // When - it is let go
        listener.stop();
        const accepted = await waiting;
        const left = [readdirSync(held), readFileSync(join(standing, 's.sock'), 'utf8')];
        closeSync(dir);
        rmSync(state, { force: true, recursive: true });

        // Then - it accepts nothing more, its name stays in its folder, and the file where the process stood is kept
        expect([accepted, ...left]).toStrictEqual([undefined, ['s.sock'], 'theirs']);
    });

    test('a reader that never reads is cut once more waits for it than the bound, and its reads end', async () => {
        // Given - a socket whose connections keep at most 256 KiB waiting, and a client that connects and never reads
        const { state } = loadedDoor(temporaryFolder);
        process.chdir(state);
        const listener = listened('w.sock', { linger: 60_000, most: 256 * 1024 });
        const client = createConnection({ path: join(state, 'w.sock') });
        client.pause();
        const connection = await listener.accept();

        // When - 16 MiB are written to it, a mebibyte at a time
        for (let written = 0; written < 16; written += 1) {
            connection?.write(new Uint8Array(mebibyte));
        }
        const read = await connection?.read();
        let received = 0;
        const ended = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            received += chunk.length;
        });
        client.on('close', () => {
            ended.resolve(undefined);
        });
        client.resume();
        await ended.promise;
        listener.stop();
        process.chdir('/');
        rmSync(state, { force: true, recursive: true });

        // Then - the connection's reads ended, and the client was cut before it was handed everything
        expect([read, received < 16 * mebibyte]).toStrictEqual([undefined, true]);
    });

    test('a connection closed with bytes waiting for a reader that never reads is cut once its linger has passed', async () => {
        // Given - a socket whose closed connections linger 50 ms, a client that never reads, and 4 MiB written to it
        const { state } = loadedDoor(temporaryFolder);
        process.chdir(state);
        const listener = listened('l.sock', { linger: 50, most: 64 * mebibyte });
        const client = createConnection({ path: join(state, 'l.sock') });
        client.pause();
        const connection = await listener.accept();
        connection?.write(new Uint8Array(4 * mebibyte));

        // When - it is closed, and the client reads only once the linger has passed
        connection?.close();
        await Bun.sleep(200);
        let received = 0;
        const ended = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            received += chunk.length;
        });
        client.on('close', () => {
            ended.resolve(undefined);
        });
        client.resume();
        await ended.promise;
        listener.stop();
        process.chdir('/');
        rmSync(state, { force: true, recursive: true });

        // Then - the client was cut before it was handed everything
        expect(received).toBeLessThan(4 * mebibyte);
    });

    test('a client that stops sending and never reads settles only once nothing waits for it', async () => {
        // Given - a socket whose closed connections linger 200 ms, and 4 MiB written to a client that never reads
        const { state } = loadedDoor(temporaryFolder);
        process.chdir(state);
        const listener = listened('h.sock', { linger: 200, most: 64 * mebibyte });
        const client = createConnection({ path: join(state, 'h.sock') });
        client.pause();
        const connection = await listener.accept();
        connection?.write(new Uint8Array(4 * mebibyte));

        // When - the client ends its side, and the connection is closed
        client.end();
        const read = await connection?.read();
        connection?.close();
        await connection?.settled();
        const waiting = connection?.waiting();
        client.destroy();
        listener.stop();
        process.chdir('/');
        rmSync(state, { force: true, recursive: true });

        // Then - its reads ended, and nothing is kept for it
        expect([read, waiting]).toStrictEqual([undefined, 0]);
    });

    test('a reader that reads keeps its connection though more than the bound is written to it in all', async () => {
        // Given - a socket whose connections keep at most 256 KiB waiting, and a client that reads as bytes come
        const { state } = loadedDoor(temporaryFolder);
        process.chdir(state);
        const listener = listened('r.sock', { linger: 60_000, most: 256 * 1024 });
        const client = createConnection({ path: join(state, 'r.sock') });
        const got = { bytes: 0 };
        const ended = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            got.bytes += chunk.length;
        });
        client.on('close', () => {
            ended.resolve(undefined);
        });
        const connection = await listener.accept();

        // When - 4 MiB are written to it, 128 KiB at a time, each once the client read what came before
        for (let written = 1; written <= 32; written += 1) {
            connection?.write(new Uint8Array(128 * 1024));
            await reached(got, written * 128 * 1024);
        }
        connection?.close();
        await ended.promise;
        listener.stop();
        process.chdir('/');
        rmSync(state, { force: true, recursive: true });

        // Then - it was handed every byte: what it read is never counted against the bound
        expect(got.bytes).toBe(4 * mebibyte);
    });

    test('a listener let go is drained once every connection closed with bytes waiting has written them, or lingered', async () => {
        // Given - a socket whose closed connections linger 60 s, a paused client, and 1 MiB written then closed
        const { state } = loadedDoor(temporaryFolder);
        process.chdir(state);
        const listener = listened('d.sock', { linger: 60_000, most: 64 * mebibyte });
        const client = createConnection({ path: join(state, 'd.sock') });
        client.pause();
        let received = 0;
        const ended = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            received += chunk.length;
        });
        client.on('close', () => {
            ended.resolve(undefined);
        });
        const connection = await listener.accept();
        connection?.write(new Uint8Array(mebibyte));
        connection?.close();

        // When - it is let go, its draining begun while the client reads nothing, then the client reads
        listener.stop();
        let atDrain = -1;
        const draining = (async (): Promise<void> => {
            await listener.drained();
            atDrain = received;
        })();
        client.resume();
        await draining;
        await ended.promise;
        process.chdir('/');
        rmSync(state, { force: true, recursive: true });

        // Then - the drain waited for the reader to take what no buffer of the system holds, and it was handed all
        expect([atDrain > 0, received]).toStrictEqual([true, mebibyte]);
    });
});
