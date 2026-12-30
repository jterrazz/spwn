import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { UnansweredError } from '../../../application/gateway/transport.ts';
import { dial } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { book, Held, outcome, pair, turns } from './support/held.ts';

describe('carried', () => {
    // invariant: beside the ask it answers, the door reads one stop and no more: a flood of them waits unread, and each
    // is answered in turn once the ask ended.
    test('a flood of stops runs one beside the ask, and the rest once it ended', async () => {
        // Given - a door that answers an ask when it is let, and counts its stops
        const context = background();
        const [mini, studio] = [new Held(), new Held()];
        const asked = Promise.withResolvers<undefined>();
        const served = Promise.withResolvers<Uint8Array>();
        const first = Promise.withResolvers<undefined>();
        let stops = 0;
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => {
                asked.resolve(undefined);
                return await served.promise;
            },
            stop: async () => {
                stops += 1;
                first.resolve(undefined);
                return await Promise.resolve(Buffer.from('told'));
            },
        };
        const [near, far] = await pair();
        void outcome(answer(door, context, far));
        const way = await dial(context, near, studio.key, mini.fingerprint);
        const reply = way.send(context, Buffer.from('a frame'));
        await asked.promise;

        // When - fifty stops are sent while it runs, then it ends
        const sent = Array.from({ length: 50 }, async () => await way.stop(context, Buffer.of(1)));
        await first.promise;
        await turns(50);
        const beside = stops;
        served.resolve(Buffer.from('served'));
        const said = [await reply, ...(await Promise.all(sent))].map((one) =>
            Buffer.from(one).toString(),
        );
        way.close();

        // Then - one ran beside the ask, and each reply came in its place
        expect([beside, stops]).toStrictEqual([1, 50]);
        expect(said).toStrictEqual(['served', ...Array.from({ length: 50 }, () => 'told')]);
    });

    // invariant: a stop the far door never answers ends with its context, and its connection with it: a reply that came
    // later would be read as the next ask's.
    test('a stop never answered ends with its context, and closes the way', async () => {
        // Given - a door that answers a frame and never a stop
        const context = background();
        const [mini, studio] = [new Held(), new Held()];
        const asked = Promise.withResolvers<undefined>();
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => await Promise.resolve(Buffer.from('served')),
            stop: async () => {
                asked.resolve(undefined);
                return await Promise.withResolvers<Uint8Array>().promise;
            },
        };
        const [near, far] = await pair();
        void outcome(answer(door, context, far));
        const way = await dial(context, near, studio.key, mini.fingerprint);
        const [bounded, cut] = withCancel(context);

        // When - a stop is sent, and its context ends
        const told = outcome(way.stop(bounded, Buffer.of(1)));
        await asked.promise;
        cut();
        const ended = await told;
        const next = await outcome(way.send(context, Buffer.from('a frame')));

        // Then - the first request reports cancellation and the next reports a closed channel
        expect(ended).toBeInstanceOf(UnansweredError);
        expect(next).toBeInstanceOf(UnansweredError);
        expect(
            [ended, next].map((reply) => (reply instanceof Error ? reply.message : reply)),
        ).toStrictEqual(['the context ended before a reply', 'the channel ended before a reply']);
    });
});
