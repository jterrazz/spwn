import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import type { Socket } from 'node:net';

import {
    binding,
    guestKey,
    login,
    opened,
    other,
    pinned,
    plain,
    session,
    sessionBind,
    signatureOf,
    stranger,
} from '../../../__tests__/link/bound.ts';
import {
    bufferOf,
    marshal,
    Reader,
    text,
    uint32,
} from '../../../internal/infrastructure/door/ssh.ts';
import { most } from '../../../internal/infrastructure/door/wire.ts';

function fixed(mpint: Buffer): Buffer {
    const trimmed = mpint.subarray(Math.max(0, mpint.length - 32));
    return Buffer.concat([Buffer.alloc(32 - trimmed.length), trimmed]);
}

// value: whether an ssh signature verifies under a P-256 key's blob.
function verifies(blob: Buffer, data: Buffer, signature: Buffer): boolean {
    const key = new Reader(blob);
    key.text();
    key.text();
    const point = key.text() ?? Buffer.alloc(0);
    const outer = new Reader(signature);
    outer.text();
    const inner = new Reader(outer.text() ?? Buffer.alloc(0));
    const r = inner.text() ?? Buffer.alloc(0);
    const s = inner.text() ?? Buffer.alloc(0);
    const publicKey = createPublicKey({
        format: 'jwk',
        key: {
            crv: 'P-256',
            kty: 'EC',
            x: point.subarray(1, 33).toString('base64url'),
            y: point.subarray(33, 65).toString('base64url'),
        },
    });
    const parts = Buffer.concat([fixed(r), fixed(s)]);
    return verify('sha256', data, { dsaEncoding: 'ieee-p1363', key: publicKey }, parts);
}

// value: a connection's close, once its other end ended it; a connection never ended keeps the proof waiting until its
// bound.
async function closedOf(socket: Socket): Promise<void> {
    await new Promise((resolve) => {
        socket.once('close', resolve);
    });
}

// invariant: the agent holds this Mac's device key alone and signs a login to a session bound to the host key pinned
// for a machine of this Mac, and nothing else: no binding, a binding the host key did not sign, a host key not pinned,
// a forwarded binding, a login for another session, or any data that is not a login is refused, and the key signs
// nothing; and no key is added, removed or locked. That it never reaches the owner's own agent is W-04's: no code of
// the program names the variable that finds it.
describe('agent', () => {
    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: the agent lists the device key alone', async () => {
        // Given - an agent of this Mac's key
        const { blob, client } = await opened();

        // When - its keys are listed
        const keys = await client.list();

        // Then - the device key is the one key
        expect(keys.map((one) => one.blob.toString('base64'))).toStrictEqual([
            blob.toString('base64'),
        ]);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a login bound to a pinned guest is signed by the device key', async () => {
        // Given - a connection bound to a session of a pinned guest
        const { blob, client, mac } = await opened();
        const bound = await client.extension(sessionBind, pinned());

        // When - the login of that session is asked
        const signature = await client.sign(blob, plain(blob));

        // Then - the device key signed it, once
        expect(bound).toBe(true);
        expect(verifies(blob, plain(blob), signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.key.signed).toBe(1);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a login bound to the host of a pinned guest is signed by the device key', async () => {
        // Given - a connection bound to a session of a pinned guest
        const { blob, client, mac } = await opened();
        const bound = await client.extension(sessionBind, pinned());

        // When - the login bound to that guest's host key is asked
        const data = login(session, blob, guestKey.blob);
        const signature = await client.sign(blob, data);

        // Then - the device key signed it, once
        expect(bound).toBe(true);
        expect(verifies(blob, data, signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.key.signed).toBe(1);
    });

    test.each<[string, (() => Buffer) | undefined, (blob: Buffer) => Buffer]>([
        ['no binding', undefined, plain],
        [
            'a binding the host key did not sign',
            () => binding(guestKey, session, false, other),
            plain,
        ],
        ['a host key not pinned', () => binding(stranger, session, false), plain],
        ['a forwarded binding', () => binding(guestKey, session, true), plain],
        ['a login for another session', pinned, (blob) => login(other, blob)],
        ['a signature of a file', pinned, () => Buffer.from('SSHSIG\0\0\0\u0004file')],
        [
            'a login with bytes after it',
            pinned,
            (blob) => Buffer.concat([plain(blob), Buffer.from([0])]),
        ],
        [
            "a login bound to a host other than the session's",
            pinned,
            (blob) => login(session, blob, stranger.blob),
        ],
        [
            'a login bound to a host with bytes after it',
            pinned,
            (blob) => Buffer.concat([login(session, blob, guestKey.blob), Buffer.from([0])]),
        ],
    ])(
        'testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: %s',
        async (_name, bind, data) => {
            // Given - a connection bound as the case says, or not at all
            const { blob, client, mac } = await opened();
            if (bind !== undefined) {
                await client.extension(sessionBind, bind());
            }

            // When - the case's data is asked to be signed
            const signature = await client.sign(blob, data(blob));

            // Then - nothing is signed
            expect(signature).toBeUndefined();
            expect(mac.key.signed).toBe(0);
        },
    );

    test.each<[string, (blob: Buffer) => Buffer, number]>([
        ['bound to the host is', (blob) => login(session, blob, guestKey.blob), 1],
        ['that names no host is not', plain, 0],
        ['bound to another host is not', (blob) => login(session, blob, stranger.blob), 0],
        ['of another user is not', (blob) => login(session, blob, guestKey.blob, 'root'), 0],
        [
            'by another algorithm is not',
            (blob) =>
                Buffer.from(
                    login(session, blob, guestKey.blob)
                        .toString('latin1')
                        .replace('ecdsa-sha2-nistp256', 'ecdsa-sha2-nistp384'),
                    'latin1',
                ),
            0,
        ],
    ])(
        'testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: for a machine, a login %s signed',
        async (_name, data, signed) => {
            // Given - a connection of a machine, bound to a session of a pinned guest it may enter as `admin`
            const { blob, client, mac } = await opened(() => true, 'admin');
            const bound = await client.extension(sessionBind, pinned());

            // When - the login of the case is asked
            const signature = await client.sign(blob, data(blob));

            // Then - only the one that names the guest's host key, its user and the key's own algorithm is signed
            expect(bound).toBe(true);
            expect([mac.key.signed, signature === undefined ? 0 : 1]).toStrictEqual([
                signed,
                signed,
            ]);
        },
    );

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a session that stopped standing after its binding signs nothing', async () => {
        // Given - a connection bound to a session of a pinned guest, and the signatures its host key was asked about
        const asked: [string, boolean][] = [];
        let stands = true;
        const { blob, client, mac } = await opened((signature, signing) => {
            asked.push([Buffer.from(signature).toString('hex'), signing]);
            return stands;
        });
        const bound = await client.extension(sessionBind, pinned());

        // When - the session stops standing, and its login is asked
        stands = false;
        const signature = await client.sign(blob, plain(blob));

        // Then - nothing is signed, and its opening was asked about as a binding, then as a login to sign
        const opening = signatureOf(pinned()).toString('hex');
        expect(bound).toBe(true);
        expect(signature).toBeUndefined();
        expect(mac.key.signed).toBe(0);
        expect(asked).toStrictEqual([
            [opening, false],
            [opening, true],
        ]);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a request sent a byte at a time is answered once whole', async () => {
        // Given - an agent of this Mac's key, and two requests of its keys, written as one run of bytes
        const { blob, near } = await opened();
        const asked = Buffer.concat([text(Buffer.from([11])), text(Buffer.from([11]))]);
        const replies: Buffer[] = [];
        near.on('data', (chunk: unknown) => {
            replies.push(bufferOf(chunk));
        });

        // When - the client writes them one byte at a time, then waits for both answers
        for (const byte of asked) {
            near.write(Uint8Array.of(byte));
        }
        const answered = await new Promise<Buffer>((resolve) => {
            const wanted = 2 * (4 + 1 + 4 + 4 + blob.length + 4 + 'spwn device key'.length);
            near.on('data', () => {
                const all = Buffer.concat(replies);
                if (all.length >= wanted) {
                    resolve(all);
                }
            });
        });

        // Then - each was answered with the device key, the one key
        const listing = Buffer.concat([
            Buffer.from([12]),
            uint32(1),
            text(blob),
            text(Buffer.from('spwn device key')),
        ]);
        expect(answered).toStrictEqual(Buffer.concat([text(listing), text(listing)]));
    });

    test.each<[string, number]>([
        ['a request past 16 MiB', most + 1],
        ['a request of no bytes', 0],
    ])(
        'testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: %s ends the connection',
        async (_name, size) => {
            // Given - an agent of this Mac's key, a client connected to it
            const { near } = await opened();
            const closed = closedOf(near);

            // When - the client sends the length of a request of the case's size
            near.write(uint32(size));

            // Then - the agent ends the connection
            await closed;
            expect(near.closed).toBe(true);
        },
    );

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a binding refused leaves the connection signing nothing', async () => {
        // Given - a connection whose first binding was refused, then bound to a pinned guest
        const { blob, client, mac } = await opened();
        const refused = await client.extension(sessionBind, binding(stranger, other, false));
        await client.extension(sessionBind, pinned());

        // When - the login of the session bound is asked
        const signature = await client.sign(blob, plain(blob));

        // Then - nothing is signed
        expect(refused).toBe(false);
        expect(signature).toBeUndefined();
        expect(mac.key.signed).toBe(0);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: no key is added, removed or locked', async () => {
        // Given - an agent of this Mac's key, and each request that would change what it holds
        const { blob, client } = await opened();
        const added = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x ?? '';
        const asked: Readonly<Record<string, readonly Buffer[]>> = {
            add: [
                Buffer.from([17]),
                marshal('ssh-ed25519', Buffer.from(added, 'base64url'), Buffer.alloc(64), 'added'),
            ],
            lock: [Buffer.from([22]), text('x')],
            remove: [Buffer.from([18]), text(blob)],
            'remove all': [Buffer.from([19])],
            unlock: [Buffer.from([23]), text('x')],
        };

        // When - each is asked, then an extension the agent does not know
        const answered: Record<string, boolean> = {};
        for (const [name, parts] of Object.entries(asked)) {
            answered[name] = await client.succeeds(...parts);
        }
        answered.query = await client.extension('query', Buffer.alloc(0));

        // Then - every one failed
        expect(answered).toStrictEqual({
            add: false,
            lock: false,
            query: false,
            remove: false,
            'remove all': false,
            unlock: false,
        });
    });
});
