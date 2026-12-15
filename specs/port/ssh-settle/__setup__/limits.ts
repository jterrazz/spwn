import { connect } from 'node:net';

import type { Ran, Run } from './cases.ts';
import { answer } from './door.ts';
import { deviceKey } from './enclave.ts';
import { listen, tsDial } from './peers.ts';
import { start } from './tasks.ts';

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

// invariant: the handshake's limit of the link, ten seconds as the Go link had it, is met on both sides: a peer that
// connects and says nothing is cut by the door, and a door that never speaks is given up by the dial.
export const limitRuns = (): readonly Run[] => [
    { name: 'a silent peer is cut by the TypeScript door', run: tsDoorSilent },
    {
        name: 'a door that never speaks is given up by the TypeScript dial',
        run: async () =>
            await mute(
                'a door that never speaks is given up by the TypeScript dial',
                async (port, fingerprint) => await tsDial(port, deviceKey(), fingerprint),
            ),
    },
];
