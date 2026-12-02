import { generateKeyPairSync } from 'node:crypto';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { marshal, text } from '../../../internal/infrastructure/door/ssh.ts';
import { AgentClient, binding, hostbound, hostKey, login, verifies } from '../__setup__/client.ts';
import { connection, newMacOf } from '../__setup__/linktest.ts';
import type { Mac } from '../__setup__/linktest.ts';

const guestKey = hostKey();
const stranger = hostKey();
const session = Buffer.from('the session of this login');
const other = Buffer.from('another session');

// value: an agent of this Mac's device key, which pins `guestKey` alone, a client connected to it, and the blob of the
// device key.
async function opened(): Promise<{ blob: Buffer; client: AgentClient; mac: Mac }> {
    const mac = await newMacOf('studio', '0.42.0');
    const [near, far] = await connection();
    void mac.link.agent(
        background(),
        far,
        async (_context, line) => await Promise.resolve(line === guestKey.line),
    );
    return {
        blob: Buffer.from(mac.line.split(' ')[1] ?? '', 'base64'),
        client: new AgentClient(near),
        mac,
    };
}

const sessionBind = 'session-bind@openssh.com';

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
        const bound = await client.extension(sessionBind, binding(guestKey, session, false));

        // When - the login of that session is asked
        const signature = await client.sign(blob, login(session, blob));

        // Then - the device key signed it, once
        expect(bound).toBe(true);
        expect(verifies(blob, login(session, blob), signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.key.signed).toBe(1);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a login bound to the host of a pinned guest is signed by the device key', async () => {
        // Given - a connection bound to a session of a pinned guest
        const { blob, client, mac } = await opened();
        const bound = await client.extension(sessionBind, binding(guestKey, session, false));

        // When - the login bound to that guest's host key is asked
        const data = hostbound(session, blob, guestKey.blob);
        const signature = await client.sign(blob, data);

        // Then - the device key signed it, once
        expect(bound).toBe(true);
        expect(verifies(blob, data, signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.key.signed).toBe(1);
    });

    test.each<[string, (() => Buffer) | undefined, (blob: Buffer) => Buffer]>([
        ['no binding', undefined, (blob) => login(session, blob)],
        [
            'a binding the host key did not sign',
            () => binding(guestKey, session, false, other),
            (blob) => login(session, blob),
        ],
        [
            'a host key not pinned',
            () => binding(stranger, session, false),
            (blob) => login(session, blob),
        ],
        [
            'a forwarded binding',
            () => binding(guestKey, session, true),
            (blob) => login(session, blob),
        ],
        [
            'a login for another session',
            () => binding(guestKey, session, false),
            (blob) => login(other, blob),
        ],
        [
            'a signature of a file',
            () => binding(guestKey, session, false),
            () => Buffer.from('SSHSIG\0\0\0\u0004file'),
        ],
        [
            'a login with bytes after it',
            () => binding(guestKey, session, false),
            (blob) => Buffer.concat([login(session, blob), Buffer.from([0])]),
        ],
        [
            "a login bound to a host other than the session's",
            () => binding(guestKey, session, false),
            (blob) => hostbound(session, blob, stranger.blob),
        ],
        [
            'a login bound to a host with bytes after it',
            () => binding(guestKey, session, false),
            (blob) => Buffer.concat([hostbound(session, blob, guestKey.blob), Buffer.from([0])]),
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

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a binding refused leaves the connection signing nothing', async () => {
        // Given - a connection whose first binding was refused, then bound to a pinned guest
        const { blob, client, mac } = await opened();
        const refused = await client.extension(sessionBind, binding(stranger, other, false));
        await client.extension(sessionBind, binding(guestKey, session, false));

        // When - the login of the session bound is asked
        const signature = await client.sign(blob, login(session, blob));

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
