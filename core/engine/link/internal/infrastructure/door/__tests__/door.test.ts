import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../../device/contract/device.ts';
import { dial, opened } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { channelType } from '../wire.ts';
import { book, Held, outcome, pair, refusal, row, turns } from './__setup__/held.ts';

// value: ssh's reasons a channel is refused: prohibited, and a type unknown.
const prohibited = 1;
const unknownChannelType = 3;

// value: how many times a door asks its book about the key of one dial, the login and the recognition after it.
async function recognitions(mini: Held, studio: Held): Promise<number> {
    const context = background();
    let calls = 0;
    const counted: Door = {
        key: mini.key,
        recognize: async (_context, line) => {
            calls += 1;
            return await book(studio)(_context, line);
        },
    };
    const [near, far] = await pair();
    const answered = outcome(answer(counted, context, far));
    const way = await dial(context, near, studio.key, mini.fingerprint);
    way.close();
    await answered;
    return calls;
}

describe('door', () => {
    // invariant: the door opens the one channel `link@spwn` to a key it trusts and refuses every other type as ssh's
    // unknown channel type, on a connection that goes on answering its link.
    test('testTheDoorOpensTheLinkChannelAlone', async () => {
        // Given - a link dialed to a door that serves its frames
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => await Promise.resolve(Buffer.from('served')),
        };
        const [near, far] = await pair();
        const answered = outcome(answer(door, context, far));
        const way = await dial(context, near, studio.key, mini.fingerprint);

        // When - it asks every other channel type, then sends a frame
        const refused: unknown[] = [];
        for (const kind of [
            'session',
            'direct-tcpip',
            'auth-agent@openssh.com',
            `${channelType}2`,
        ]) {
            refused.push(await outcome(opened(way.conn, kind)));
        }
        const body = await way.send(context, Buffer.from('a frame'));
        way.close();
        const ended = await answered;

        // Then - each was refused as unknown, and the link still answered
        expect(refused).toMatchObject(
            Array.from({ length: 4 }, () => ({ reason: unknownChannelType })),
        );
        expect(Buffer.from(body).toString()).toBe('served');
        expect(ended).toBeUndefined();
    });

    // invariant: an `x11` or `forwarded-tcpip` channel asked with none of the fields its type carries is no channel
    // ssh2's door reads: the connection ends there and nothing is opened, where x/crypto refused it as unknown and went
    // on (`specs/port/divergences.md`, "The link's transport").
    test.each(['x11', 'forwarded-tcpip'])(
        'a %s channel asked bare ends its connection, and opens nothing',
        async (kind) => {
            // Given - a link dialed to a door that counts what it serves
            const context = background();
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
            const answered = outcome(answer(door, context, far));
            const way = await dial(context, near, studio.key, mini.fingerprint);

            // When - the dialer asks that channel with none of its fields
            const said = await refusal(opened(way.conn, kind));
            const ended = await answered;

            // Then - the connection ended with no answer, and nothing was served
            expect(said).toBe('No response from server');
            expect(ended).toBeUndefined();
            expect(served).toStrictEqual([]);
        },
    );

    // invariant: `link@spwn` is opened only to the key ssh proved once the book recognized it again after the login
    // (plan amendment 12, condition 3): asked while the book still answers, it is refused as prohibited and nothing is
    // served. Before the login, ssh2 itself refuses every channel (`lib/server.js`, `!this.authenticated`).
    test('a link channel asked before the book recognized the key again is refused, and nothing is served', async () => {
        // Given - a door whose book answers every ask of a login, and holds back the one after it
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const asked = await recognitions(mini, studio);
        let calls = 0;
        const served: string[] = [];
        const door: Door = {
            key: mini.key,
            recognize: async (_context, line) => {
                calls += 1;
                if (calls === asked) {
                    return await Promise.withResolvers<Row>().promise;
                }
                return await book(studio)(_context, line);
            },
            serve: async () => {
                served.push('served');
                return await Promise.resolve(Buffer.from('served'));
            },
        };
        const [near, far] = await pair();
        void outcome(answer(door, context, far));

        // When - the dialer opens the link as soon as it is logged in
        const dialed = await outcome(dial(context, near, studio.key, mini.fingerprint));
        far.destroy();

        // Then - the channel was refused as prohibited, and nothing was served
        expect(dialed).toMatchObject({ reason: prohibited });
        expect(served).toStrictEqual([]);
    });

    // invariant: a Mac is dialed only to the key this Mac paired for it: a door that answers with another key is refused
    // before this Mac's key signs anything.
    test('a door that answers with another key than the one paired is refused before anything is signed', async () => {
        // Given - a door that answers with its own key, and a dialer that paired another
        const context = background();
        const [mini, studio, paired] = [new Held(), new Held(), new Held()];
        const [near, far] = await pair();
        void outcome(answer({ key: mini.key, recognize: book(studio) }, context, far));

        // When - the dialer dials under the print it paired
        const said = await refusal(dial(context, near, studio.key, paired.fingerprint));
        far.destroy();

        // Then - it is refused as another key, and its key signed nothing
        expect(said).toContain('another key than the one this Mac paired');
        expect(studio.signed).toBe(0);
    });

    // invariant: a peer that connects and never speaks is cut once the handshake's ten seconds are spent: the door
    // arms that limit before the handshake, and its connection ends when the limit is reached, with nothing proved.
    test('testAPeerThatStallsIsCutAtTheHandshakeLimit', async () => {
        // Given - a door whose limit the proof holds, and a peer that never speaks
        const mini = new Held();
        let limit = 0;
        let cut: (() => void) | undefined;
        const armed = Promise.withResolvers<undefined>();
        const door: Door = {
            after: (after, cutting) => {
                limit = after;
                cut = cutting;
                armed.resolve(undefined);
                return () => undefined;
            },
            key: mini.key,
            recognize: async () => await Promise.resolve(row('studio')),
        };
        const [near, far] = await pair();
        let settled = false;
        const watched = async (): Promise<string> => {
            const said = await refusal(answer(door, background(), far));
            settled = true;
            return said;
        };
        const answered = watched();
        await armed.promise;
        await turns(20);
        const before = settled;

        // When - the limit is reached
        cut?.();
        const said = await answered;
        near.destroy();

        // Then - the limit was ten seconds, nothing ended before it, and the connection ended with nothing proved
        expect({ before, limit, said }).toStrictEqual({
            before: false,
            limit: 10_000,
            said: 'the handshake was not done within its time',
        });
    });
});
