import { generateKeyPairSync } from 'node:crypto';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { agent } from '../agent.ts';
import { marshal, text } from '../ssh.ts';
import { AgentClient, binding, hostbound, hostKey, login, verifies } from './__setup__/client.ts';
import { Held, pair } from './__setup__/held.ts';

const guestKey = hostKey();
const stranger = hostKey();
const session = Buffer.from('the session of this login');
const other = Buffer.from('another session');

async function opened(): Promise<{ client: AgentClient; mac: Held }> {
    const mac = new Held();
    const [near, far] = await pair();
    void agent(background(), far, mac.key, async (_context, line) => await Promise.resolve(line === guestKey.line));
    const client = new AgentClient(near);
    const keys = await client.list();
    expect(keys.map((one) => one.blob.toString('base64'))).toEqual([mac.blob.toString('base64')]);
    return { client, mac };
}

const sessionBind = 'session-bind@openssh.com';

// invariant: the agent holds this Mac's device key alone and signs a login to a session bound to the host key pinned
// for a machine of this Mac, and nothing else: no binding, a binding the host key did not sign, a host key not pinned,
// a forwarded binding, a login for another session, or any data that is not a login is refused, and the key signs
// nothing; and no key is added, removed or locked. That it never reaches the owner's own agent is W-04's: no code of
// the program names the variable that finds it.
describe('agent', () => {
    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a login bound to a pinned guest is signed by the device key', async () => {
        const { client, mac } = await opened();
        expect(await client.extension(sessionBind, binding(guestKey, session, false))).toBe(true);
        const signature = await client.sign(mac.blob, login(session, mac.blob));
        expect(signature).toBeDefined();
        expect(verifies(mac.blob, login(session, mac.blob), signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.signed).toBe(1);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a login bound to the host of a pinned guest is signed by the device key', async () => {
        const { client, mac } = await opened();
        expect(await client.extension(sessionBind, binding(guestKey, session, false))).toBe(true);
        const data = hostbound(session, mac.blob, guestKey.blob);
        const signature = await client.sign(mac.blob, data);
        expect(verifies(mac.blob, data, signature ?? Buffer.alloc(0))).toBe(true);
        expect(mac.signed).toBe(1);
    });

    test.each<[string, (() => Buffer) | undefined, (blob: Buffer) => Buffer]>([
        ['no binding', undefined, (blob) => login(session, blob)],
        ['a binding the host key did not sign', () => binding(guestKey, session, false, other), (blob) => login(session, blob)],
        ['a host key not pinned', () => binding(stranger, session, false), (blob) => login(session, blob)],
        ['a forwarded binding', () => binding(guestKey, session, true), (blob) => login(session, blob)],
        ['a login for another session', () => binding(guestKey, session, false), (blob) => login(other, blob)],
        ['a signature of a file', () => binding(guestKey, session, false), () => Buffer.from('SSHSIG\0\0\0\u0004file')],
        ['a login with bytes after it', () => binding(guestKey, session, false), (blob) => Buffer.concat([login(session, blob), Buffer.from([0])])],
        ["a login bound to a host other than the session's", () => binding(guestKey, session, false), (blob) => hostbound(session, blob, stranger.blob)],
        ['a login bound to a host with bytes after it', () => binding(guestKey, session, false), (blob) => Buffer.concat([hostbound(session, blob, guestKey.blob), Buffer.from([0])])],
    ])('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: %s', async (_name, bind, data) => {
        const { client, mac } = await opened();
        if (bind !== undefined) {
            await client.extension(sessionBind, bind());
        }
        expect(await client.sign(mac.blob, data(mac.blob))).toBeUndefined();
        expect(mac.signed).toBe(0);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: a binding refused leaves the connection signing nothing', async () => {
        const { client, mac } = await opened();
        expect(await client.extension(sessionBind, binding(stranger, other, false))).toBe(false);
        await client.extension(sessionBind, binding(guestKey, session, false));
        expect(await client.sign(mac.blob, login(session, mac.blob))).toBeUndefined();
        expect(mac.signed).toBe(0);
    });

    test('testTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing: no key is added, removed or locked', async () => {
        const { client, mac } = await opened();
        const added = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x ?? '';
        const asked: Readonly<Record<string, readonly Buffer[]>> = {
            add: [Buffer.from([17]), marshal('ssh-ed25519', Buffer.from(added, 'base64url'), Buffer.alloc(64), 'added')],
            lock: [Buffer.from([22]), text('x')],
            remove: [Buffer.from([18]), text(mac.blob)],
            'remove all': [Buffer.from([19])],
            unlock: [Buffer.from([23]), text('x')],
        };
        for (const parts of Object.values(asked)) {
            expect(await client.succeeds(...parts)).toBe(false);
        }
        expect(await client.extension('query', Buffer.alloc(0))).toBe(false);
    });
});
