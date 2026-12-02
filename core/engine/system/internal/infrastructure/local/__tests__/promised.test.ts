import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { realKernel } from '../kernel.ts';
import { kernelDoor } from './__setup__/door.ts';
import { ending } from './__setup__/ending.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const folder = mkdtempSync(join(tmpdir(), 'door-peer-'));
const user = process.getuid?.() ?? -1;
const { door, state } = await kernelDoor(realKernel(ending), temporaryFolder);
const { constants, peercred: peer } = door;

afterAll(() => {
    rmSync(folder, { force: true, recursive: true });
    rmSync(state, { force: true, recursive: true });
});

function accepting(accepted: (connection: object) => void): {
    data: () => void;
    open: (connection: object) => void;
} {
    return {
        data: (): void => undefined,
        open: (connection): void => {
            accepted(connection);
        },
    };
}

onGuest('promised', () => {
    afterEach(settled);

    test('testThePeerOfALocalSocketIsTheUserItRunsAs: the peer of a local socket is the user it runs as', async () => {
        // Given - a local socket in a folder of its own, listened on and connected to by this process
        const far = Promise.withResolvers<object>();
        const listener = Bun.listen({
            socket: accepting(far.resolve),
            unix: join(folder, 'own.sock'),
        });
        const near = await Bun.connect({
            socket: accepting(() => undefined),
            unix: join(folder, 'own.sock'),
        });
        const told = { far: await peer(await far.promise), near: await peer(near) };
        near.end();
        listener.stop(true);

        // Then - the kernel says the peer of each end runs as the user this process runs as
        expect(told).toStrictEqual({ far: { value: user }, near: { value: user } });
    });

    test('a socket that listens has no peer', async () => {
        // Given - a local socket this process listens on, which no one has connected to
        const listener = Bun.listen({
            socket: accepting(() => undefined),
            unix: join(folder, 'listening.sock'),
        });
        const told = await peer(listener);
        listener.stop(true);

        // Then - no user is answered for it, the one who listens least of all
        expect(told).toStrictEqual({ errno: constants.ENOTCONN });
    });

    test('a connection over the network has no peer', async () => {
        // Given - a connection of this process to itself over the loopback
        const far = Promise.withResolvers<object>();
        const listener = Bun.listen({
            hostname: '127.0.0.1',
            port: 0,
            socket: accepting(far.resolve),
        });
        const near = await Bun.connect({
            hostname: '127.0.0.1',
            port: listener.port,
            socket: accepting(() => undefined),
        });
        const told = { far: await peer(await far.promise), near: await peer(near) };
        near.end();
        listener.stop(true);

        // Then - no user is answered for either end, as neither is a local socket
        expect(told).toStrictEqual({
            far: { errno: constants.EOPNOTSUPP },
            near: { errno: constants.EOPNOTSUPP },
        });
    });

    test('a connection that holds no descriptor has no peer', async () => {
        // Given - connections whose descriptor is missing, no number, a fraction, below zero or past every descriptor
        const given = [
            {},
            { fd: '3' },
            { fd: Number.NaN },
            { fd: 0.5 },
            { fd: -1 },
            { fd: 2 ** 31 },
        ];

        // Then - none is asked of the kernel as a descriptor it was never given
        const told = await Promise.all(given.map(async (connection) => await peer(connection)));
        expect(told).toStrictEqual([
            { errno: constants.EBADF },
            { errno: constants.EBADF },
            { errno: constants.EINVAL },
            { errno: constants.EINVAL },
            { errno: constants.EINVAL },
            { errno: constants.EINVAL },
        ]);
    });
});
