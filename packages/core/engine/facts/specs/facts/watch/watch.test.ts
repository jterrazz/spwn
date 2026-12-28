import { settled } from '../../../__tests__/facts/clock.ts';
import { cups, Desk, removed } from '../../../__tests__/facts/desk.ts';

describe('watch', () => {
    test('hands what is held at once, and reads what is too old', async () => {
        // Given - an answer kept a minute ago
        const desk = new Desk();
        await desk.ask();
        await desk.clock.pass(60_000);
        desk.truth = 'two';
        const watched = desk.watch();

        // Then - it is told in the same turn, then what it became
        expect(watched.told.map((one) => cups(one))).toStrictEqual([['one']]);
        expect(watched.told[0]).toMatchObject({ keys: ['cups.list {"name":""}'], whole: true });
        await desk.clock.pass(100);
        expect(cups(watched.told[1])).toStrictEqual(['two']);
        watched.leave();
        await watched.ended;
    });

    test('says nothing when only the date changed', async () => {
        // Given - a fact looked at for a minute, whose every answer has a new date
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(60_000);

        // Then - it was read each ten seconds, and told once
        expect(desk.reads).toBe(7);
        expect(watched.told).toHaveLength(2);
        watched.leave();
        await watched.ended;
    });

    test('hears within a minute of a wake, whatever the declaration allows', async () => {
        // Given - a fact worth showing an hour, and a wall clock that jumped two hours as this Mac slept
        const desk = new Desk({ fresh: { after: [], most: 3600 } });
        const watched = desk.watch();
        await settled();
        desk.clock.at += 7_200_000;
        desk.truth = 'two';
        await desk.clock.pass(60_100);

        // Then - it was read again
        expect(cups(watched.told.at(-1))).toStrictEqual(['two']);
        watched.leave();
        await watched.ended;
    });

    test.each([
        [86_400, 300_000],
        [60, 60_000],
    ])(
        'asks again a watched failure of a read worth %i s after %i ms, never at a look',
        async (most, wait) => {
            // Given - a read that failed, and somebody who watches it
            const desk = new Desk({ fresh: { after: [], most } });
            desk.failure = removed.of('one');
            const watched = desk.watch();
            await settled();
            desk.failure = undefined;

            // When - somebody else looks just before the wait is over, then it is
            await desk.clock.pass(wait - 1);
            const other = desk.watch();
            await settled();
            const before = desk.reads;
            await desk.clock.pass(101);

            // Then - it was read once more, and what it found is told
            expect([before, desk.reads]).toStrictEqual([1, 2]);
            expect(cups(watched.told.at(-1))).toStrictEqual(['one']);
            watched.leave();
            other.leave();
            await Promise.all([watched.ended, other.ended]);
        },
    );

    test('reads again what is shown once the wall clock went back', async () => {
        // Given - a fact worth showing an hour, looked at, and a clock set back a day
        const desk = new Desk({ fresh: { after: [], most: 3600 } });
        const watched = desk.watch();
        await settled();
        desk.clock.at -= 86_400_000;
        desk.truth = 'two';
        await desk.clock.pass(60_100);

        // Then - its answer, dated later than now, was read again
        expect(cups(watched.told.at(-1))).toStrictEqual(['two']);
        watched.leave();
        await watched.ended;
    });

    test('tells a fact as soon as its own read ends, whatever another one takes', async () => {
        // Given - two facts looked at, an act that changes both, and the read of the first one held back
        const desk = new Desk();
        const watched = desk.watch({}, { names: ['slow', 'quick'] });
        await desk.clock.pass(200);
        desk.held = 'slow';
        desk.act(() => {
            desk.truth = 'two';
        });
        await settled();
        const told = watched.told.at(-1)?.facts.map(({ key }) => key);

        // Then - the second one is told with no wait, alone, and the first one once it is read
        expect(told).toStrictEqual(['cups.list {"name":"quick"}']);
        desk.held = false;
        await desk.release();
        await desk.clock.pass(100);
        expect(watched.told.at(-1)?.facts.map(({ key }) => key)).toStrictEqual([
            'cups.list {"name":"slow"}',
        ]);
        watched.leave();
        await watched.ended;
    });

    test('tells a reader that comes back what it lacks alone', async () => {
        // Given - a reader that held a revision and left
        const desk = new Desk();
        const first = desk.watch();
        await desk.clock.pass(100);
        first.leave();
        await first.ended;
        const { epoch, facts } = first.told.at(-1) ?? { epoch: '', facts: [] };
        const rev = facts[0]?.rev;

        // Then - nothing is told again, unless another run of the engine told that revision
        const same = desk.watch({ rev }, { epoch });
        const other = desk.watch({ rev }, { epoch: 'another' });
        expect(same.told[0]).toMatchObject({ facts: [], whole: false });
        expect(other.told[0]).toMatchObject({ whole: true });
        expect(cups(other.told[0])).toStrictEqual(['one']);
        expect(new Desk({ seed: 2 }).watch().told[0]?.epoch).not.toBe(epoch);
        for (const one of [same, other]) {
            one.leave();
            await one.ended;
        }
    });

    test.each([
        [0, 0],
        [100, 1],
        [200, 1],
    ])('stops waiting when the reader leaves after %i ms', async (after, expected) => {
        // Given - a watch resting, waiting for a slow reader, or idle after its first answer
        const desk = new Desk();
        let drains = 0;
        const watched = desk.watch(
            {},
            {
                drained: async () => {
                    drains += 1;
                    if (after === 100) {
                        await Promise.withResolvers<never>().promise;
                    }
                },
            },
        );
        await desk.clock.pass(after);
        watched.leave();
        await watched.ended;

        // Then - it never starts another drain or schedules another read
        expect(drains).toBe(expected);
        expect(desk.clock.waiting()).toBe(0);
    });

    test('keeps for a slow reader the facts it lacks, never a queue', async () => {
        // Given - a reader that takes nothing, while the cups change twenty times
        const desk = new Desk();
        const drain = { up: (): void => undefined };
        const watched = desk.watch(
            {},
            {
                drained: async () => {
                    await new Promise<void>((resolve) => {
                        drain.up = resolve;
                    });
                },
            },
        );
        for (let at = 0; at < 20; at += 1) {
            desk.act(() => {
                desk.truth = String(at);
            });
            await desk.clock.pass(200);
        }
        expect(watched.told).toHaveLength(1);

        // Then - once it takes, it is told the last alone
        drain.up();
        await desk.clock.pass(200);
        expect(watched.told.map((one) => cups(one))).toStrictEqual([[], ['19']]);
        watched.leave();
        await watched.ended;
    });

    test('tells ten messages a second at most', async () => {
        // Given - cups that change each hundredth of a second, for one second
        const desk = new Desk();
        const watched = desk.watch();
        for (let at = 0; at < 100; at += 1) {
            desk.act(() => {
                desk.truth = String(at);
            });
            await desk.clock.pass(10);
        }
        await desk.clock.pass(100);

        // Then - it was told once a tenth of a second, the last of them all the same
        expect(watched.told.length).toBeLessThanOrEqual(12);
        expect(cups(watched.told.at(-1))).toStrictEqual(['99']);
        watched.leave();
        await watched.ended;
    });

    test('tells a fact that is gone, and one that came back', async () => {
        // Given - a fact looked at, whose thing is removed and made again
        const desk = new Desk();
        const watched = desk.watch();
        await desk.clock.pass(100);
        desk.act(() => {
            desk.failure = removed.of('cups');
        });
        await desk.clock.pass(100);
        desk.act(() => {
            desk.failure = undefined;
        });
        await desk.clock.pass(100);

        // Then - both are told
        expect(watched.told.map((one) => cups(one))).toStrictEqual([[], ['one'], ['-'], ['one']]);
        watched.leave();
        await watched.ended;
    });

    test('watches a folder while it is looked at, and reads all the same', async () => {
        // Given - a fact a folder holds, armed before its first read
        const folder: { armed: number; changed: () => void; reads: number } = {
            armed: 0,
            changed: () => undefined,
            reads: -1,
        };
        const desk: Desk = new Desk({
            folder: (changed) => {
                Object.assign(folder, { armed: folder.armed + 1, changed, reads: desk.reads });
                return () => {
                    folder.armed -= 1;
                };
            },
        });
        const watched = desk.watch();
        expect(folder).toMatchObject({ armed: 1, reads: 0 });
        await settled();

        // When - the folder says it changed, then says nothing of a second change
        desk.truth = 'two';
        folder.changed();
        await desk.clock.pass(100);
        expect(cups(watched.told.at(-1))).toStrictEqual(['two']);
        desk.truth = 'three';
        await desk.clock.pass(10_100);

        // Then - both are told, and nothing is watched once nobody looks
        expect(cups(watched.told.at(-1))).toStrictEqual(['three']);
        watched.leave();
        await watched.ended;
        expect(folder.armed).toBe(0);
        expect(desk.clock.waiting()).toBe(0);
    });

    test.each([99, -1, 'x'])(
        'drops what a reader held at the revision %s, which was never told',
        async (rev) => {
            // Given - a fact told once, and a reader of the same run that holds a revision of no message
            const desk = new Desk();
            await desk.ask();
            const first = desk.watch();
            const epoch = first.told[0]?.epoch ?? '';
            const watched = desk.watch({ rev }, { epoch });

            // Then - it is told everything, as a reader of another run is
            expect(watched.told[0]).toMatchObject({ epoch, whole: true });
            expect(cups(watched.told[0])).toStrictEqual(['one']);
            first.leave();
            watched.leave();
            await Promise.all([first.ended, watched.ended]);
        },
    );

    test('hands an answer an act may have changed as stale, then as it is', async () => {
        // Given - an answer kept, an act since, and a watch opened after it
        const desk = new Desk();
        await desk.ask();
        desk.act(() => undefined);
        const watched = desk.watch();

        // Then - it is said stale at once, and told again once read, though its words are the same
        expect(cups(watched.told[0])).toStrictEqual(['one~']);
        await desk.clock.pass(100);
        expect(cups(watched.told[1])).toStrictEqual(['one']);
        watched.leave();
        await watched.ended;
    });
});
