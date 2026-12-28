import { settled } from '../../../__tests__/facts/clock.ts';
import { cups, Desk } from '../../../__tests__/facts/desk.ts';

describe('acts', () => {
    test('makes a fact stale when it begins and when it ends', async () => {
        // Given - a fact looked at, and an act that lasts
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(200);
        const ended = desk.acting('cups.wash');
        await settled();
        expect(desk.reads).toBe(2);
        desk.truth = 'two';
        ended();
        await desk.clock.pass(200);

        // Then - it was read at both, and told once, when it changed
        expect(desk.reads).toBe(3);
        expect(watched.told.map((one) => cups(one))).toStrictEqual([[], ['one'], ['two']]);
        watched.leave();
        await watched.ended;
    });

    test('touches no fact that does not name it', async () => {
        // Given - an answer kept, and an act on something else
        const desk = new Desk();
        await desk.ask();
        desk.acting('plates.wash')();
        await desk.ask();

        // Then - it is still the one kept
        expect(desk.reads).toBe(1);
    });

    test('sees what it just did while it runs', async () => {
        // Given - an answer kept, and an act that changes it and reads it before it ends
        const desk = new Desk();
        await desk.ask();
        const ended = desk.acting('cups.wash');
        await desk.ask();
        desk.truth = 'two';

        // Then - the act reads the truth
        const said = await desk.ask();
        expect(said).toBe('two');
        ended();
    });

    test('has the read after a call it answered told once, though its words be the same', async () => {
        // Given - a fact looked at, and an act that makes it false for a while, in which a call reads it
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(200);
        const ended = desk.acting('cups.wash');
        await desk.clock.pass(200);
        desk.truth = 'none';
        const said = await desk.ask();
        desk.truth = 'one';

        // When - the act ends, another one follows, and nobody calls
        ended();
        await desk.clock.pass(200);
        desk.act(() => undefined);
        await desk.clock.pass(200);

        // Then - the call read the false one, and the watch told the true one again, once
        expect(said).toBe('none');
        expect(watched.told.map((one) => cups(one))).toStrictEqual([[], ['one'], ['one']]);
        watched.leave();
        await watched.ended;
    });

    test('has a read under way when a call was answered beside it told again by the next', async () => {
        // Given - an act whose first read is held back while a call is answered
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(200);
        desk.held = true;
        const ended = desk.acting('cups.wash');
        await settled();
        desk.held = false;
        desk.truth = 'none';
        await desk.ask();
        desk.truth = 'one';

        // When - that read answers, then the act ends
        await desk.release();
        await desk.clock.pass(200);
        const before = watched.told.length;
        ended();
        await desk.clock.pass(200);

        // Then - the words read before the call are not told as if they were later than it
        expect(before).toBe(2);
        expect(watched.told.slice(before).map((one) => cups(one))).toStrictEqual([['one']]);
        watched.leave();
        await watched.ended;
    });

    test('has a read it crossed made once more', async () => {
        // Given - a read under way that saw the cups as they were, and an act that changes them
        const desk = new Desk();
        desk.held = true;
        const asked = desk.ask();
        await settled();
        desk.act(() => {
            desk.truth = 'two';
        });
        await desk.release();
        await desk.release();

        // Then - who asked has what the act left
        const said = await asked;
        expect(said).toBe('two');
        expect(desk.reads).toBe(2);
    });

    test('has a read crossed twice shown, and said stale', async () => {
        // Given - a fact looked at, whose read an act crosses, and crosses again
        const desk = new Desk();
        desk.held = true;
        const watched = desk.watch();
        await settled();
        for (const truth of ['two', 'three']) {
            desk.act(() => {
                desk.truth = truth;
            });
            await desk.release();
        }
        await desk.clock.pass(100);
        expect(cups(watched.told.at(-1))).toStrictEqual(['two~']);

        // Then - it is read again, and told once more when it rests
        await desk.release();
        await desk.clock.pass(100);
        expect(cups(watched.told.at(-1))).toStrictEqual(['three']);
        expect(watched.told).toHaveLength(3);
        watched.leave();
        await watched.ended;
    });

    // invariant: what the table reads is only shown; an act reads for itself, and what it does rests on that.
    test('is told no look, where a read of the table is one', async () => {
        // Given - a fact the table read
        const desk = new Desk();
        await desk.ask();

        // When - it is read while an act runs
        const ended = desk.acting('cups.wash');
        await desk.ask();
        ended();

        // Then - the first read was a look, and the second was not
        expect(desk.looked).toStrictEqual([true, false]);
    });

    test('waits two seconds at most for whoever looks and never reads', async () => {
        // Given - a folder's fact looked at by one that takes nothing it is handed
        const stuck = Promise.withResolvers<undefined>();
        const desk = new Desk({ folder: () => () => undefined });
        const watched = desk.watch(
            {},
            {
                drained: async () => {
                    await stuck.promise;
                },
            },
        );
        await settled();
        desk.act(() => {
            desk.truth = 'two';
        });
        await settled();

        // When - an act waits for what it changed to be seen
        let seen = false;
        const waits = (async () => {
            await desk.seen('cups.wash');
            seen = true;
        })();
        await desk.clock.pass(1999);
        const early = seen;
        await desk.clock.pass(1);

        // Then - it goes on after two seconds
        expect([early, seen]).toStrictEqual([false, true]);
        stuck.resolve(undefined);
        await waits;
        watched.leave();
        await watched.ended;
    });
});
