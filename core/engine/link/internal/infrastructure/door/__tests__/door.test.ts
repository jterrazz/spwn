import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../../device/contract/device.ts';
import { dial, opened } from '../dial.ts';
import { answer, judgedBeforeSigning } from '../door.ts';
import type { Door } from '../door.ts';
import { channelType } from '../wire.ts';
import { book, Held, outcome, pair, refusal, row, turns, withoutStrict } from './__setup__/held.ts';

// value: ssh's reason a channel of a type unknown is refused.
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

        // When - it asks every other channel type and a remote forward, then sends a frame
        const refused: unknown[] = [];
        for (const kind of [
            'session',
            'direct-tcpip',
            'auth-agent@openssh.com',
            `${channelType}2`,
        ]) {
            refused.push(await outcome(opened(way.conn, kind)));
        }
        const forwarded = await new Promise<Error | undefined>((resolve) => {
            way.conn.forwardIn('127.0.0.1', 0, (error) => {
                resolve(error);
            });
        });
        const body = await way.send(context, Buffer.from('a frame'));
        way.close();
        const ended = await answered;

        // Then - each was refused as unknown, a global request for a remote forward was refused, and the link still answered
        expect(refused).toMatchObject(
            Array.from({ length: 4 }, () => ({ reason: unknownChannelType })),
        );
        expect(forwarded).toBeInstanceOf(Error);
        expect(Buffer.from(body).toString()).toBe('served');
        expect(ended).toBeUndefined();
    });

    // invariant: an `x11`, `forwarded-tcpip` or `forwarded-streamlocal@openssh.com` channel asked with none of the fields its type carries is no channel
    // ssh2's door reads: the connection ends there and nothing is opened, where x/crypto refused it as unknown and went
    // on (`specs/port/divergences.md`, "The link's transport").
    test.each(['x11', 'forwarded-tcpip', 'forwarded-streamlocal@openssh.com'])(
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

            // Then - the connection ended with ssh2's own error told, and nothing was served
            expect(said).toBe('No response from server');
            expect(ended).toBeInstanceOf(Error);
            expect(served).toStrictEqual([]);
        },
    );

    // invariant: `link@spwn` is opened only to the key ssh proved once the book recognized it again after the login
    // (plan amendment 12, condition 3): asked while the book is still answering, the channel waits for the answer and
    // is served once it came, as the Go door recognizes before it opens anything. Before the login, ssh2 itself
    // refuses every channel (`lib/server.js`, `!this.authenticated`).
    test('a link channel asked while the book recognizes the key again waits for it, and is served', async () => {
        // Given - a door whose book takes 60 ms to answer each ask
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const door: Door = {
            key: mini.key,
            recognize: async (_context, line) => {
                await new Promise<void>((resolve) => {
                    setTimeout(resolve, 60);
                });
                return await book(studio)(_context, line);
            },
            serve: async () => await Promise.resolve(Buffer.from('served')),
        };
        const [near, far] = await pair();
        const answered = outcome(answer(door, context, far));

        // When - the dialer opens the link as soon as it is logged in, and sends a frame
        const way = await dial(context, near, studio.key, mini.fingerprint);
        const body = await way.send(context, Buffer.from('a frame'));
        way.close();
        const ended = await answered;

        // Then - the link connected and the frame was served
        expect(Buffer.from(body).toString()).toBe('served');
        expect(ended).toBeUndefined();
    });

    // invariant: a book that never answers the second ask opens nothing: the channel waits, and the connection ends
    // with the dialer or the context.
    test('a link channel asked while the book never answers the second ask opens nothing, and nothing is served', async () => {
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

        // When - the dialer opens the link as soon as it is logged in, and the connection is cut
        let settled = false;
        const watched = async (): Promise<unknown> => {
            const said = await outcome(dial(context, near, studio.key, mini.fingerprint));
            settled = true;
            return said;
        };
        const dialed = watched();
        await turns(50);
        const before = settled;
        far.destroy();
        await dialed;

        // Then - the dial was still waiting, and nothing was served
        expect(before).toBe(false);
        expect(served).toStrictEqual([]);
    });

    // invariant: a key the book no longer recognizes once it is logged in is proved to nobody: the door answers with the
    // book's own reason, and the link is never opened.
    test('a key the book forgets between the login and the link ends the connection with the reason, and opens nothing', async () => {
        // Given - a door whose book recognizes a login and refuses the ask after it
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
                    throw new Error('the book forgot the key');
                }
                return await book(studio)(_context, line);
            },
            serve: async () => {
                served.push('served');
                return await Promise.resolve(Buffer.from('served'));
            },
        };
        const [near, far] = await pair();
        const answered = refusal(answer(door, context, far));

        // When - the dialer opens the link as soon as it is logged in
        const dialed = await outcome(dial(context, near, studio.key, mini.fingerprint));
        const said = await answered;

        // Then - the door said why, the dialer got no link, and nothing was served
        expect(said).toBe('the book forgot the key');
        expect(dialed).toBeInstanceOf(Error);
        expect(served).toStrictEqual([]);
    });

    // invariant: the door refuses a handshake whose peer does not ask for the strict key exchange, which ssh2 enforces
    // only when both ends ask (plan amendment 60, `specs/port/divergences.md`, "The link's transport"): x/crypto
    // accepted such a peer, the door does not, and nothing is signed, proved or served: the peer's KEXINIT is judged
    // before the device key signs the exchange.
    test('a peer that does not ask for the strict key exchange is refused before the device key signs', async () => {
        // Given - a door that serves, and a dialer whose key exchange does not carry the strict marker
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const served: string[] = [];
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => {
                served.push('served');
                return await Promise.resolve(Buffer.from('served'));
            },
        };
        const [near, far] = await pair();
        const answered = refusal(answer(door, context, far));

        // When - the dialer dials it
        const dialed = await outcome(
            dial(context, withoutStrict(near), studio.key, mini.fingerprint),
        );
        const said = await answered;

        // Then - the door refused it for that, its key signed nothing, the dial got no link, and nothing was served
        expect(said).toBe('the peer did not ask for the strict key exchange');
        expect(mini.signed).toBe(0);
        expect(dialed).toBeInstanceOf(Error);
        expect(served).toStrictEqual([]);
    });

    // invariant: the door's key is asked nothing before a connection exists to judge: with none, the check refuses and
    // tells the door how the connection ended.
    test('the check before the device key signs refuses a connection that does not exist', () => {
        // Given - a door that holds no connection yet, and the ends it was told
        const ended: (Error | undefined)[] = [];
        const check = judgedBeforeSigning({
            connection: undefined,
            ended: (error) => {
                ended.push(error);
            },
        });

        // When - the check runs
        const run = (): void => {
            check();
        };

        // Then - it refuses with the strict key exchange's words, and the door was told the same cause
        expect(run).toThrow('the peer did not ask for the strict key exchange');
        expect(ended.map((error) => error?.message)).toStrictEqual([
            'the peer did not ask for the strict key exchange',
        ]);
    });

    // invariant: a context that already ended ends what is asked of it at once, since no abort event fires for a signal
    // spent before its listener: a dial never connects on it, and a send on it is cut and refused.
    test('a dial on a context that already ended is refused, and a send on one ends the connection', async () => {
        // Given - a door that serves, one dialed link, and a context that ended before anything is asked of it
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
        const [ended, cancel] = withCancel(context);
        cancel();
        const [spent, others] = await pair();
        const refusedDial = refusal(dial(ended, spent, studio.key, mini.fingerprint));

        // When - the ended context sends a frame on the link, and dials a second one
        const refusedSend = await refusal(way.send(ended, Buffer.from('a frame')));
        const dialed = await refusedDial;
        others.destroy();
        await answered;

        // Then - each was refused for the context
        expect(refusedSend).toBe('the context ended');
        expect(dialed).toContain('the context ended');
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
