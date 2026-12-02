import { background } from '../../../../../../kernel/confirmation/context.ts';
import { dial, opened } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { channelType } from '../wire.ts';
import { book, Held, pair, row, turns } from './__setup__/held.ts';

// value: ssh's reason a channel of an unknown type is refused.
const unknownChannelType = 3;

describe('door', () => {
    // invariant: the door opens the one channel `link@spwn` to a key it trusts and refuses every other type as ssh's
    // unknown channel type, on a connection that goes on answering its link.
    test('testTheDoorOpensTheLinkChannelAlone', async () => {
        const mini = new Held();
        const studio = new Held();
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => await Promise.resolve(Buffer.from('served')),
        };
        const [near, far] = await pair();
        const answered = answer(door, background(), far).catch((error: unknown) => error);
        const way = await dial(background(), near, studio.key, mini.fingerprint);
        for (const kind of ['session', 'direct-tcpip', 'auth-agent@openssh.com', `${channelType}2`]) {
            const refused = await opened(way.conn, kind).then(
                () => undefined,
                (error: unknown) => error,
            );
            expect(refused).toMatchObject({ reason: unknownChannelType });
        }
        const body = await way.send(background(), Buffer.from('a frame'));
        expect(Buffer.from(body).toString()).toBe('served');
        way.close();
        expect(await answered).toBeUndefined();
    });

    // invariant: an `x11` or `forwarded-tcpip` channel asked with none of the fields its type carries is no channel
    // ssh2's door reads: the connection ends there and nothing is opened, where x/crypto refused it as unknown and went
    // on (`specs/port/divergences.md`, "The link's transport").
    test.each(['x11', 'forwarded-tcpip'])('a %s channel asked bare ends its connection, and opens nothing', async (kind) => {
        const mini = new Held();
        const studio = new Held();
        const served: string[] = [];
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => {
                served.push(kind);
                return await Promise.resolve(Buffer.from('served'));
            },
        };
        const [near, far] = await pair();
        const answered = answer(door, background(), far).catch((error: unknown) => error);
        const way = await dial(background(), near, studio.key, mini.fingerprint);
        const refused = await opened(way.conn, kind).then(
            () => 'opened',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );
        expect(refused).toBe('No response from server');
        expect(await answered).toBeUndefined();
        expect(served).toEqual([]);
    });

    // invariant: a peer that connects and never speaks is cut once the handshake's ten seconds are spent: the door
    // arms that limit before the handshake, and its connection ends when the limit is reached, with nothing proved.
    test('testAPeerThatStallsIsCutAtTheHandshakeLimit', async () => {
        const mini = new Held();
        let limit = 0;
        let cut: (() => void) | undefined;
        const armed = Promise.withResolvers<void>();
        const door: Door = {
            after: (after, cutting) => {
                limit = after;
                cut = cutting;
                armed.resolve();
                return () => undefined;
            },
            key: mini.key,
            recognize: async () => await Promise.resolve(row('studio')),
        };
        const [near, far] = await pair();
        let settled = false;
        const answered = answer(door, background(), far).then(
            () => 'proved',
            (error: unknown) => error,
        );
        void answered.finally(() => {
            settled = true;
        });
        await armed.promise;
        expect(limit).toBe(10_000);
        await turns(20);
        expect(settled).toBe(false);
        cut?.();
        expect(await answered).toBeInstanceOf(Error);
        near.destroy();
    });
});
