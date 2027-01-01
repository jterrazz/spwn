import { background } from '../../../../../kernel/confirmation/context.ts';
import { at, dev, settled, stood } from '../../../__tests__/machine/door/stood.ts';
import type { Running } from '../../../internal/application/doors.ts';

const barred = 'Spwn cannot prove it made it';
const opening = [
    'proved',
    'keep',
    'dial',
    'sh',
    `socket ${at}`,
    `socket ${at.replace('engine', 'pipe')}`,
    `socket ${at.replace('engine', 'agent')}`,
    'stat',
];

describe('doors', () => {
    test('a running machine gets its door in order, and its caller is the creation this Mac read', async () => {
        // Given - one machine that runs
        const { begin, calls, did, doors, openings } = stood();

        // When - the engine begins to answer, and a program of the machine connects
        await begin();
        openings[0]?.call();

        // Then - its disk is proved and its program kept before anything is opened, and the folder is made anew first
        expect(did).toStrictEqual(opening);
        expect(calls.map((each) => each.caller)).toStrictEqual([
            { creation: dev.creation, id: 'dev' },
        ]);
        expect(doors.why('dev')).toBeUndefined();
    });

    test('each connection comes with the socket it was made on', async () => {
        // Given - a door open
        const { begin, calls, openings } = stood();
        await begin();

        // When - a program of the machine connects to each socket
        for (const way of ['pipe', 'engine', 'agent'] as const) {
            openings[0]?.call(way);
        }

        // Then - each is told from the others, of the same machine
        expect(calls.map((each) => each.way)).toStrictEqual(['pipe', 'engine', 'agent']);
        expect(new Set(calls.map((each) => each.caller.creation)).size).toBe(1);
    });

    test('a start before the engine answers opens nothing', async () => {
        // Given - an engine that answers at no door yet
        const { did, doors } = stood();

        // When - a machine starts
        doors.started('dev');
        await settled();

        // Then - nothing was asked of it
        expect(did).toStrictEqual([]);
    });

    test.each([
        ['another disk', { proved: false }, 'its disk is not proved to be the one Spwn made', 1],
        ['no right program', { lacking: 'its disk is full' }, 'its disk is full', 2],
    ])(
        'a machine with %s keeps its door shut until it starts again, and says why',
        async (_what, asked, why, steps) => {
            // Given - a machine whose cause no wait changes
            const { begin, did, doors, openings, waits } = stood(asked);

            // When - its door is opened
            await begin();

            // Then - nothing is opened, and no other try is made
            expect(doors.why('dev')).toBe(why);
            expect(did).toHaveLength(steps);
            expect([openings, waits]).toStrictEqual([[], []]);
        },
    );

    test('a machine its record bars is said why, its disk never read nor tried again', async () => {
        // Given - a machine its record alone says no door opens in
        const { begin, did, doors, fleet, waits } = stood();
        fleet.running = [{ ...dev, barred }];

        // When - the engine begins to answer
        await begin();

        // Then - the cause is the record, and no other try is made
        expect(doors.why('dev')).toBe(barred);
        expect([did, waits]).toStrictEqual([[], []]);
    });

    test('a door is never said opening for a machine its record bars, even before what runs is known', async () => {
        // Given - an engine that begins, whose list of what runs is still to come, and a machine its record bars
        const { doors, end, fleet } = stood({ hangs: 'dial' });
        const listed = Promise.withResolvers<readonly Running[]>();
        const other = { ...dev, creation: 'free@20270101T000000Z', id: 'free' };
        fleet.kept = [{ ...dev, barred }, other];
        fleet.running = listed.promise;
        const said = async () =>
            await Promise.all(
                ['dev', 'free', 'lost'].map(async (id) => await doors.told(background(), id)),
            );
        const quiet = await said();
        void doors.begin(background(), () => undefined);

        // When - each is asked for before the list comes, as its opening begins, then once it is known
        const first = await said();
        doors.started('dev');
        doors.started('free');
        const begun = await said();
        listed.resolve(fleet.kept);
        await settled();
        const last = await said();

        // Then - why is the same from the first answer, and only the other is ever said opening
        const each = [barred, 'Spwn is opening it', undefined];
        expect(quiet).toStrictEqual([undefined, undefined, undefined]);
        expect([first, begun, last]).toStrictEqual([each, each, each]);
        end();
    });

    test('a door cut is opened again, later each time, and never once its machine is off', async () => {
        // Given - a machine whose socket is refused with no cause
        const { begin, did, doors, fleet, next, waits } = stood({ refuses: 'Unable to bind' });
        await begin();

        // When - three more tries fail, then the machine is stopped
        await next();
        await next();
        await next();
        fleet.running = [];
        const before = did.length;
        await next();

        // Then - each wait is twice the one before, then nothing is asked and nothing is said
        expect(waits).toStrictEqual([1000, 2000, 4000, 8000]);
        expect(did).toHaveLength(before);
        expect(doors.why('dev')).toBeUndefined();
    });

    test('a cut ends the calls it carried, and the next door opens after the shortest wait', async () => {
        // Given - a door open for two minutes, with a call
        const { begin, calls, clock, next, openings, waits } = stood();
        await begin();
        openings[0]?.call();
        clock.now = 120_000;

        // When - its connection ends, and the wait passes
        openings[0]?.cut();
        await settled();
        const ended = calls[0]?.context.signal.aborted;
        await next();
        openings[1]?.call();

        // Then - the call ended, and another door answers
        expect(ended).toBe(true);
        expect(waits).toStrictEqual([1000]);
        expect(calls).toHaveLength(2);
        expect(calls[1]?.context.signal.aborted).toBe(false);
    });

    test('a machine deleted loses its door and its calls at once, and one made again keeps its own', async () => {
        // Given - a machine with a call, then another made under its name
        const { begin, calls, did, doors, fleet, openings } = stood();
        await begin();
        openings[0]?.call();
        const again = { ...dev, creation: 'dev@20270102T000000Z' };

        // When - the first is forgotten, the second starts, and the first is forgotten once more
        doors.forget(dev.creation);
        const ended = calls[0]?.context.signal.aborted;
        const late = openings[0]?.call();
        await settled();
        fleet.running = [again];
        doors.started('dev');
        await settled();
        doors.forget(dev.creation);
        openings[1]?.call();

        // Then - nothing of the first is answered, and the second calls as itself
        expect([ended, late?.ended]).toStrictEqual([true, true]);
        expect(did.filter((step) => step === 'close')).toHaveLength(1);
        expect(calls.map((each) => each.caller.creation)).toStrictEqual([
            dev.creation,
            again.creation,
        ]);
        expect(calls[1]?.context.signal.aborted).toBe(false);
    });

    test('a machine deleted while its door opens gets none', async () => {
        // Given - an engine that answers, and a machine that starts
        const { begin, calls, did, doors, openings } = stood();
        await begin();
        doors.started('dev');

        // When - it is forgotten before its door is open
        doors.forget(dev.creation);
        await settled();
        openings.at(-1)?.call();

        // Then - no call is answered
        expect(calls).toStrictEqual([]);
        expect(did.at(-1)).not.toBe('stat');
    });

    test('a machine started again changes its door for a new one', async () => {
        // Given - a door with a call
        const { begin, calls, doors, openings } = stood();
        await begin();
        openings[0]?.call();

        // When - its machine starts again
        doors.started('dev');
        await settled();
        openings[1]?.call();

        // Then - the first call ended, and the second is answered
        expect(calls.map((each) => each.context.signal.aborted)).toStrictEqual([true, false]);
    });

    test('an engine that ends shuts every door', async () => {
        // Given - a door with a call
        const { begin, calls, did, end, openings } = stood();
        await begin();
        openings[0]?.call();

        // When - the engine ends
        end();
        await settled();

        // Then - the call ended and the connection is closed
        expect(calls[0]?.context.signal.aborted).toBe(true);
        expect(did.at(-1)).toBe('close');
    });
});
