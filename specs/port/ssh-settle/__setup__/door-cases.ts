import { generateKeyPairSync } from 'node:crypto';

import { algorithmCases } from './cases.ts';
import type { Case, Ran, Run } from './cases.ts';
import { answer, strictKex } from './door.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { listen, peerDial } from './peers.ts';
import { start } from './tasks.ts';
import type { Oracle } from './world.ts';

export interface Door {
    readonly close: () => void;
    readonly peer: DeviceKey;
    readonly port: number;
}

// value: the TypeScript door a run meets its peers at, trusting the one device key the Go oracle's own door trusts too.
export const openDoor = async (oracle: Oracle): Promise<Door> => {
    const peer = deviceKey(await Bun.file(oracle.tsKey).text());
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

const algorithmRun = (door: Door, oracle: Oracle, each: Case): Run => ({
    name: `the door: ${each.name}`,
    run: async (): Promise<Ran> => {
        const before = strictKex();
        const ts = await peerDial(door.port, each.override, { keys: [door.peer] });
        const strict = strictKex() > before;
        const go = await peerDial(oracle.door, each.override, { keys: [door.peer] });
        return {
            actual: { go: go.outcome, strict: ts.outcome !== 'proved' || strict, ts: ts.outcome },
            expected: { go: each.go, strict: true, ts: each.ts },
            name: `the door: ${each.name}`,
            said: `${ts.said} | ${go.said}`,
        };
    },
});

const edLoginRun = (door: Door, oracle: Oracle): Run => ({
    name: 'the door: a login with an ed25519 key',
    run: async (): Promise<Ran> => {
        const { privateKey } = generateKeyPairSync('ed25519');
        const login = privateKey.export({ format: 'pem', type: 'pkcs8' });
        const ts = await peerDial(door.port, {}, { keys: [], login });
        const go = await peerDial(oracle.door, {}, { keys: [], login });
        return {
            actual: { go: go.outcome, ts: ts.outcome },
            expected: { go: 'refused', ts: 'refused' },
            name: 'the door: a login with an ed25519 key',
            said: `${ts.said} | ${go.said}`,
        };
    },
});

// invariant: `MaxAuthTries` 2 holds as the Go door holds it: an agent of five keys the book never paired, then the
// paired one, is hung up on at the same key by both doors, after the three keys they let it offer.
const fiveKeysRun = (door: Door, oracle: Oracle): Run => ({
    name: 'the door: an agent of five unknown keys, then the trusted one, is hung up on',
    run: async (): Promise<Ran> => {
        const keys = [deviceKey(), deviceKey(), deviceKey(), deviceKey(), deviceKey(), door.peer];
        const ts = await peerDial(door.port, {}, { keys });
        const go = await peerDial(oracle.door, {}, { keys });
        return {
            actual: {
                go: go.outcome,
                goOffered: go.offered,
                ts: ts.outcome,
                tsOffered: ts.offered,
            },
            expected: { go: 'refused', goOffered: 3, ts: 'hung-up', tsOffered: 3 },
            name: 'the door: an agent of five unknown keys, then the trusted one, is hung up on',
            said: `${ts.said} | ${go.said}`,
        };
    },
});

export const doorRuns = (door: Door, oracle: Oracle): readonly Run[] => [
    ...algorithmCases.map((each) => algorithmRun(door, oracle, each)),
    edLoginRun(door, oracle),
    fiveKeysRun(door, oracle),
];
