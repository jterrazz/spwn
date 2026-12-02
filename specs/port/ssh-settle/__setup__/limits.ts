import { connect } from 'node:net';

import type { Ran, Run } from './cases.ts';
import { answer } from './door.ts';
import { deviceKey } from './enclave.ts';
import { goDial, listen, tsDial } from './peers.ts';
import { start } from './tasks.ts';
import type { Oracle } from './world.ts';

const limit = 10;

// value: a time against the ten seconds of the handshake, half a second early and a second and a half late allowed.
const against = (seconds: number): string =>
    seconds >= limit - 0.5 && seconds <= limit + 1.5 ? 'at the limit' : `${seconds.toFixed(1)} s`;

const silentAt = async (port: number): Promise<number> => {
    const began = performance.now();
    const socket = connect(port, '127.0.0.1');
    socket.on('data', () => undefined);
    socket.on('error', () => undefined);
    await new Promise((resolve) => {
        socket.on('close', resolve);
    });
    return (performance.now() - began) / 1000;
};

const made = (name: string, took: number, said: string): Ran => ({
    actual: { cut: against(took) },
    expected: { cut: 'at the limit' },
    name,
    said,
});

const tsDoorSilent = async (): Promise<Ran> => {
    const door = await listen((socket) => {
        start(answer({ key: deviceKey(), recognize: () => false, serve: () => undefined }, socket));
    });
    const took = await silentAt(door.port);
    door.close();
    return made('a silent peer is cut by the TypeScript door', took, `${took.toFixed(1)} s`);
};

const goDoorSilent = async (oracle: Oracle): Promise<Ran> => {
    const took = await silentAt(oracle.door);
    return made('a silent peer is cut by the Go door', took, `${took.toFixed(1)} s`);
};

const mute = async (
    name: string,
    dialer: (port: number, fingerprint: string) => Promise<{ said: string }>,
): Promise<Ran> => {
    const door = await listen(() => undefined);
    const began = performance.now();
    const dialed = await dialer(door.port, deviceKey().fingerprint);
    const took = (performance.now() - began) / 1000;
    door.close();
    return made(name, took, dialed.said);
};

// invariant: the handshake's limit of the Go link, ten seconds, is met on both sides by both ends: a peer that connects
// and says nothing is cut by a door at it, and a door that never speaks is given up by a dial at it.
export const limitRuns = (oracle: Oracle): readonly Run[] => [
    { name: 'a silent peer is cut by the TypeScript door', run: tsDoorSilent },
    {
        name: 'a silent peer is cut by the Go door',
        run: async () => await goDoorSilent(oracle),
    },
    {
        name: 'a door that never speaks is given up by the TypeScript dial',
        run: async () =>
            await mute(
                'a door that never speaks is given up by the TypeScript dial',
                async (port, fingerprint) => await tsDial(port, deviceKey(), fingerprint),
            ),
    },
    {
        name: 'a door that never speaks is given up by the Go dial',
        run: async () =>
            await mute(
                'a door that never speaks is given up by the Go dial',
                async (port, fingerprint) => await goDial(oracle, port, fingerprint),
            ),
    },
];
