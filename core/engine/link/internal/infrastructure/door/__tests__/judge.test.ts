import type { OtherContext, PublicKeyContext } from 'ssh2';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../../device/contract/device.ts';
import { judge } from '../judge.ts';
import type { Judged } from '../judge.ts';
import { hostKey } from '../../../../specs/link/__setup__/client.ts';
import { book, Held, row } from './__setup__/held.ts';

const studio = new Held();
const stranger = new Held();

// value: a book that trusts every key.
async function trusting(): Promise<Row> {
    return await Promise.resolve(row('anyone'));
}

// value: what the door answered each request of a login: `accepted`, `refused` (it goes on), or `hung up`.
type Said = 'accepted' | 'hung up' | 'refused';

function fresh(): Judged {
    return { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
}

function other(method: OtherContext['method'], said: Said[]): OtherContext {
    return {
        accept: () => {
            said.push('accepted');
        },
        method,
        reject: () => {
            said.push('refused');
        },
        username: 'spwn',
    };
}

function offered(key: Held, said: Said[], signature?: Buffer): PublicKeyContext {
    return {
        accept: () => {
            said.push('accepted');
        },
        hashAlgo: 'sha256',
        key: { algo: 'ecdsa-sha2-nistp256', data: key.blob },
        method: 'publickey',
        reject: () => {
            said.push('refused');
        },
        username: 'spwn',
        ...(signature === undefined ? {} : { blob: Buffer.from('the session'), signature }),
    };
}

// value: each request judged in order on one connection, and what the door answered, `hung up` where it ended it.
async function login(
    asks: readonly ((said: Said[]) => OtherContext | PublicKeyContext)[],
): Promise<Said[]> {
    const judged = fresh();
    const said: Said[] = [];
    for (const ask of asks) {
        const on = await judge(book(studio), background(), judged, ask(said));
        if (!on) {
            said.push('hung up');
            break;
        }
    }
    return said;
}

// invariant: the Go door's `MaxAuthTries` 2 as x/crypto counts it: the first `none` is free, a key offered and
// refused costs nothing for its first two, a signature refused costs one, the door hangs up at two without the last
// refusal, and 128 requests of any kind end the connection too.
describe('judge', () => {
    // invariant: a key is a device key only when it is a P-256 key offered as one: a book that trusts every line
    // still has a key of another type, or named as another type, refused.
    test.each([
        ['an ed25519 key offered as ed25519', 'ssh-ed25519', hostKey().blob],
        ['an ed25519 key offered as a P-256 key', 'ecdsa-sha2-nistp256', hostKey().blob],
        ['a P-256 key offered as ed25519', 'ssh-ed25519', studio.blob],
    ])('%s is refused though the book trusts it', async (_name, algo, data) => {
        // Given - a book that trusts every key, and a key offered under that name
        const said: Said[] = [];
        const asked: PublicKeyContext = {
            accept: () => {
                said.push('accepted');
            },
            hashAlgo: 'sha256',
            key: { algo, data },
            method: 'publickey',
            reject: () => {
                said.push('refused');
            },
            username: 'spwn',
        };

        // When - it is judged
        const on = await judge(trusting, background(), fresh(), asked);

        // Then - it was refused, and the door went on
        expect({ on, said }).toStrictEqual({ on: true, said: ['refused'] });
    });

    test('the first none is free, and the door hangs up at the second failure', async () => {
        // Given - a login that asks none twice, then a password
        const asks = [
            (said: Said[]) => other('none', said),
            (said: Said[]) => other('none', said),
            (said: Said[]) => other('password', said),
        ];

        // When - each is judged
        const said = await login(asks);

        // Then - two refusals, then the door hangs up without a third
        expect(said).toStrictEqual(['refused', 'refused', 'hung up']);
    });

    test('two keys offered and refused are free, the third and fourth cost one each', async () => {
        // Given - a login that offers a key the book never paired four times, unsigned
        const asks = Array.from({ length: 5 }, () => (said: Said[]) => offered(stranger, said));

        // When - each is judged
        const said = await login(asks);

        // Then - four refusals, and the door hangs up at the fourth
        expect(said).toStrictEqual(['refused', 'refused', 'refused', 'hung up']);
    });

    test('a key the book trusts is accepted unsigned, and a signature that does not verify costs one', async () => {
        // Given - a login that offers the trusted key, then signs twice with bytes that are no signature
        const asks = [
            (said: Said[]) => offered(studio, said),
            (said: Said[]) => offered(studio, said, Buffer.from('no signature')),
            (said: Said[]) => offered(studio, said, Buffer.from('no signature')),
        ];

        // When - each is judged
        const said = await login(asks);

        // Then - the key is accepted, the first bad signature refused, and the door hangs up at the second
        expect(said).toStrictEqual(['accepted', 'refused', 'hung up']);
    });

    test('the 128th request ends the connection, whatever it spent', async () => {
        // Given - a login that offers the trusted key 127 times, then a key the book never paired
        const asks = [
            ...Array.from({ length: 127 }, () => (said: Said[]) => offered(studio, said)),
            (said: Said[]) => offered(stranger, said),
        ];

        // When - each is judged
        const said = await login(asks);

        // Then - the free refusal of that key is not answered: the door hangs up
        expect(said.slice(-2)).toStrictEqual(['accepted', 'hung up']);
    });
});
