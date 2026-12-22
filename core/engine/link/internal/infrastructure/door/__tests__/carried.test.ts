import { background } from '../../../../../../kernel/confirmation/context.ts';
import { dial } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { book, Held, outcome, pair, turns } from './__setup__/held.ts';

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
});
