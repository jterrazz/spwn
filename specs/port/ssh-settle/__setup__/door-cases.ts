import { generateKeyPairSync } from 'node:crypto';

import { algorithmCases } from './cases.ts';
import type { Case, Ran, Run } from './cases.ts';
import { answer } from './door.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { listen, peerDial } from './peers.ts';
import { start } from './tasks.ts';

export interface Door {
    readonly close: () => void;
    readonly peer: DeviceKey;
    readonly port: number;
}

// value: the TypeScript door a run meets its peers at, trusting the one device key of the world.
export const openDoor = async (tsKey: string): Promise<Door> => {
    const peer = deviceKey(await Bun.file(tsKey).text());
    const listening = await listen((socket) => {
        start(
            answer(
                {
                    key: deviceKey(),
                    recognize: (line) => line === peer.line,
                    serve: () => ({ refused: 'no' }),
                },
                socket,
            ),
        );
    });
    return { close: listening.close, peer, port: listening.port };
};

const algorithmRun = (door: Door, each: Case): Run => ({
    name: `the door: ${each.name}`,
    run: async (): Promise<Ran> => {
        const ts = await peerDial(door.port, each.override, { keys: [door.peer] });
        return {
            actual: { ts: ts.outcome },
            expected: { ts: each.ts },
            name: `the door: ${each.name}`,
            said: ts.said,
        };
    },
});

const edLoginRun = (door: Door): Run => ({
    name: 'the door: a login with an ed25519 key',
    run: async (): Promise<Ran> => {
        const { privateKey } = generateKeyPairSync('ed25519');
        const login = privateKey.export({ format: 'pem', type: 'pkcs8' });
        const ts = await peerDial(door.port, {}, { keys: [], login });
        return {
            actual: { ts: ts.outcome },
            expected: { ts: 'refused' },
            name: 'the door: a login with an ed25519 key',
            said: ts.said,
        };
    },
});

// invariant: `MaxAuthTries` 2 holds as the Go door held it: an agent of five keys the book never paired, then the
// paired one, is hung up on after the three keys the door lets it offer.
const fiveKeysRun = (door: Door): Run => ({
    name: 'the door: an agent of five unknown keys, then the trusted one, is hung up on',
    run: async (): Promise<Ran> => {
        const keys = [deviceKey(), deviceKey(), deviceKey(), deviceKey(), deviceKey(), door.peer];
        const ts = await peerDial(door.port, {}, { keys });
        return {
            actual: { ts: ts.outcome, tsOffered: ts.offered },
            expected: { ts: 'hung-up', tsOffered: 3 },
            name: 'the door: an agent of five unknown keys, then the trusted one, is hung up on',
            said: ts.said,
        };
    },
});

export const doorRuns = (door: Door): readonly Run[] => [
    ...algorithmCases.map((each) => algorithmRun(door, each)),
    edLoginRun(door),
    fiveKeysRun(door),
];
