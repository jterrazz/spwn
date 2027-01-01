import {
    binding,
    guestKey,
    login,
    opened,
    pinned,
    session,
    sessionBind,
    stranger,
} from '../../../__tests__/link/bound.ts';
import { text, uint32 } from '../../../internal/infrastructure/door/ssh.ts';

// value: bytes with those of one run of them replaced, which they hold once.
function instead(data: Buffer, from: string, to: string): Buffer {
    return Buffer.from(data.toString('latin1').replace(from, to), 'latin1');
}

const method = 'publickey-hostbound-v00@openssh.com';

// invariant: what the agent signs for a machine is read whole and exactly: a message that is nearly the login it signs,
// a request or a binding with more in it, and a binding to no session are all refused.
describe('exact', () => {
    test.each<[string, (blob: Buffer) => Buffer]>([
        [
            'that says it is not signed',
            (blob) =>
                instead(login(session, blob, guestKey.blob), `${method}\u0001`, `${method}\0`),
        ],
        [
            'to another service',
            (blob) =>
                instead(login(session, blob, guestKey.blob), 'ssh-connection', 'ssh-connectio_'),
        ],
        ['of another key', () => login(session, stranger.blob, guestKey.blob)],
        ['bound to a host it leaves empty', (blob) => login(session, blob, Buffer.alloc(0))],
    ])('a login %s is never signed, whoever asks', async (_what, data) => {
        // Given - a connection of the owner and one of a machine, each bound to a session of a pinned guest
        const ends = [await opened(), await opened(() => true, 'admin')];
        const signed: unknown[] = [];

        // When - each asks the login of the case
        for (const { blob, client, mac } of ends) {
            await client.extension(sessionBind, pinned());
            const near = await client.sign(blob, data(blob));
            const exact = await client.sign(blob, login(session, blob, guestKey.blob));
            signed.push([near, exact !== undefined, mac.key.signed]);
        }

        // Then - only the exact one that follows is signed
        expect(signed).toStrictEqual([
            [undefined, true, 1],
            [undefined, true, 1],
        ]);
    });

    test('a request to sign with bytes after it is refused', async () => {
        // Given - a connection of a machine bound to a session of a pinned guest
        const { blob, client, mac } = await opened(() => true, 'admin');
        await client.extension(sessionBind, pinned());
        const data = login(session, blob, guestKey.blob);

        // When - its login is asked with one byte more
        const reply = await client.request(
            Buffer.from([13]),
            text(blob),
            text(data),
            uint32(0),
            Buffer.from([0]),
        );

        // Then - it is a failure, and nothing is signed
        expect([...reply]).toStrictEqual([5]);
        expect(mac.key.signed).toBe(0);
    });

    test.each<[string, () => Buffer]>([
        ['to a session of no bytes', () => binding(guestKey, Buffer.alloc(0), false)],
        ['with bytes after it', () => Buffer.concat([pinned(), Buffer.from([0])])],
    ])('a binding %s is refused', async (_what, bind) => {
        // Given - a connection of a machine
        const { client } = await opened(() => true, 'admin');

        // When - it binds as the case says
        const bound = await client.extension(sessionBind, bind());

        // Then - it is refused
        expect(bound).toBe(false);
    });
});
