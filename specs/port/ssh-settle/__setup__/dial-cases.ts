import { algorithmCases } from './cases.ts';
import type { Case, Ran, Run } from './cases.ts';
import { unsupported } from './checks.ts';
import { deviceKey } from './enclave.ts';
import { goDial, heldHostKey, peerDoor, tsDial } from './peers.ts';
import type { Dialed, Listening, Outcome } from './peers.ts';
import { fingerprintOf } from './wire.ts';
import type { Oracle } from './world.ts';

// value: a case of the dial: a peer door that answers with one list outside the link's, or with a host key that is
// of the wrong type or not the one pinned, which both dials must refuse before this Mac's key signs.
interface Dialing extends Case {
    readonly host: 'ecdsa' | 'ed25519';
    readonly pinned: boolean;
}

const dialings: readonly Dialing[] = [
    {
        go: 'proved',
        host: 'ecdsa',
        name: "the link's lists, the pinned key",
        override: {},
        pinned: true,
        ts: 'proved',
    },
    ...algorithmCases
        .filter((each) => each.override.serverHostKey === undefined)
        .map((each) => ({ ...each, host: 'ecdsa' as const, pinned: true })),
    {
        go: 'refused',
        host: 'ecdsa',
        name: 'a P-256 host key not the one pinned',
        override: {},
        pinned: false,
        ts: 'refused',
    },
    {
        go: 'refused',
        host: 'ed25519',
        name: 'an ed25519 host key, pinned',
        override: {},
        pinned: true,
        ts: 'refused',
    },
];

const dialed = async (
    each: Dialing,
    oracle: Oracle,
): Promise<{ go: Dialed | undefined; ts: Dialed | undefined }> => {
    const host = heldHostKey(each.host);
    let door: Listening;
    try {
        door = await peerDoor(each.override, host);
    } catch (error) {
        if (!unsupported(error)) {
            throw error;
        }
        return { go: undefined, ts: undefined };
    }
    const fingerprint = each.pinned ? fingerprintOf(host.getPublicSSH()) : deviceKey().fingerprint;
    const key = deviceKey(await Bun.file(oracle.tsKey).text());
    const ts = await tsDial(door.port, key, fingerprint);
    const go = await goDial(oracle, door.port, fingerprint);
    door.close();
    return { go, ts };
};

const outcomeOf = (said: Dialed | undefined): Outcome => said?.outcome ?? 'unoffered';

const dialRun = (each: Dialing, oracle: Oracle): Run => ({
    name: `the dial: ${each.name}`,
    run: async (): Promise<Ran> => {
        const { go, ts } = await dialed(each, oracle);
        return {
            actual: {
                go: outcomeOf(go),
                ts: outcomeOf(ts),
                tsSigned: ts?.signatures ?? 0,
            },
            expected: {
                go: each.go,
                ts: each.ts,
                tsSigned: each.ts === 'proved' ? 1 : 0,
            },
            name: `the dial: ${each.name}`,
            said: `${ts?.said ?? 'no peer door: ssh2 cannot offer it'} | ${go?.said ?? '-'}`,
        };
    },
});

export const dialRuns = (oracle: Oracle): readonly Run[] =>
    dialings.map((each) => dialRun(each, oracle));
