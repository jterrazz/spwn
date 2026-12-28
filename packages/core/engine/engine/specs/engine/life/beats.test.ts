import { background, readingWithin } from '../../../../../kernel/confirmation/context.ts';
import { fleet, ran, settledTurns, tick } from '../../../__tests__/engine/life/beating.ts';
import { beatEvery, Beats, boundMost } from '../../../internal/application/beats.ts';
import type { Job } from '../../../internal/application/life.ts';

describe('beats', () => {
    test('the engine wakes once a minute, whatever a window reads, and a job may run 30 s', () => {
        // Given - the one cadence of the engine and the longest a job that reads may run
        // When - they are read
        // Then - a minute, and half of it
        expect([beatEvery, boundMost]).toStrictEqual([60_000, 30_000]);
    });

    test('a machine is seen at the first beat and beaten from the next, a stopped one never', async () => {
        // Given - the three machines and a job due every minute
        const given = fleet((one) => [ran(one, 'sample')]);

        // When - three beats pass
        for (const at of [0, 1, 2]) {
            await tick(given, at);
        }

        // Then - dev and ops are beaten at each beat after the first; lab never
        expect(given.beaten).toStrictEqual([
            '1 dev sample',
            '1 ops sample',
            '2 dev sample',
            '2 ops sample',
        ]);
    });

    test('a job runs once its `every` passed on that machine, a timer a hair early losing no beat', async () => {
        // Given - a job due every minute and one every five, on beats that fall half a second early
        const given = fleet((one) => [ran(one, 'fast'), ran(one, 'slow', 300)]);
        await tick(given, 0);

        // When - eleven beats pass
        for (let at = 1; at <= 11; at += 1) {
            await tick(given, at === 6 ? at - 0.008 : at);
        }

        // Then - the fast one ran at each, the slow one at the first, the sixth and the eleventh
        const dev = given.beaten.filter((one) => one.includes('dev'));
        expect(dev.filter((one) => one.endsWith('fast'))).toHaveLength(11);
        expect(dev.filter((one) => one.endsWith('slow'))).toStrictEqual([
            '1 dev slow',
            '5.992 dev slow',
            '11 dev slow',
        ]);
    });

    test('a Mac that slept eight hours gets one beat as it wakes, and none of those it slept through', async () => {
        // Given - a machine beaten once, then a Mac asleep for eight hours
        const given = fleet((one) => [ran(one, 'sample')]);
        await tick(given, 0);
        await tick(given, 1);

        // When - it wakes, and the next beats come
        await tick(given, 481);
        await tick(given, 482);

        // Then - one run for the whole night, then the minute's
        expect(given.beaten.filter((one) => one.includes('dev'))).toStrictEqual([
            '1 dev sample',
            '481 dev sample',
            '482 dev sample',
        ]);
    });

    test('a clock set back an hour holds no job until it comes back to where it was', async () => {
        // Given - a job due every five minutes, run at the minute 100
        const given = fleet((one) => [ran(one, 'slow', 300)]);
        await tick(given, 99);
        await tick(given, 100);

        // When - the clock is set back an hour, and two beats pass
        await tick(given, 40);
        await tick(given, 41);

        // Then - it ran at once at the clock set back, then waits for its five minutes
        expect(given.beaten.filter((one) => one.includes('dev'))).toStrictEqual([
            '100 dev slow',
            '40 dev slow',
        ]);
    });

    test('a job longer than its period is never run beside itself, and the beats it lasted through are dropped', async () => {
        // Given - an act of ops that lasts three beats, due every minute, bounded at an hour
        const given = fleet((one) => [{ ...ran(one, 'night'), acts: { bound: 3600 } }]);
        await tick(given, 0);
        given.hanging.add('ops');

        // When - it begins, two more beats come, it ends, and one more beat comes
        const first = tick(given, 1);
        await settledTurns();
        await tick(given, 2);
        await tick(given, 3);
        given.hanging.clear();
        given.hung.get('ops')?.();
        await first;
        await tick(given, 4);

        // Then - ops ran it once, then once more; dev was held back by nothing
        expect(given.beaten.filter((one) => one.includes('ops'))).toStrictEqual([
            '1 ops night',
            '4 ops night',
        ]);
        expect(given.beaten.filter((one) => one.includes('dev'))).toHaveLength(4);
    });

    test('a job due while the engine closes does not begin, and the one that runs is told to stop', async () => {
        // Given - ops with a job that hangs and one after it, in an engine that can be closed
        const given = fleet((one) => [ran(one, 'sample'), ran(one, 'next')]);
        const closing = new AbortController();
        const context = { ...background(), signal: closing.signal };
        await tick(given, 0);
        given.hanging.add('ops');

        // When - the engine closes while the first runs
        const beat = given.beats.tick(context, 60_000);
        await settledTurns();
        closing.abort();
        await beat;

        // Then - the first was cut, the second never began, and nothing was told of either
        expect(given.beaten.filter((one) => one.includes('ops'))).toStrictEqual([
            '1 ops sample',
            'ops sample cut',
        ]);
        expect(given.told).toStrictEqual([]);
    });

    test('a job that does not apply to the machine is not run there, and runs where it does', async () => {
        // Given - a job that applies to ops alone
        const given = fleet((one) => [
            {
                ...ran(one, 'sample'),
                applies: async (_context, machine) => await Promise.resolve(machine === 'ops'),
            },
        ]);

        // When - the machines are seen, then beaten
        await tick(given, 0);
        await tick(given, 1);

        // Then - ops alone ran it
        expect(given.beaten).toStrictEqual(['1 ops sample']);
    });

    test('machines are beaten side by side, a job that fails stops no other, and each failure is told', async () => {
        // Given - dev failing and ops that hangs, each with two jobs
        const given = fleet((one) => [ran(one, 'sample'), ran(one, 'next')]);
        given.failing.add('dev');
        given.hanging.add('ops');
        await tick(given, 0);

        // When - a beat runs while ops hangs, which is then let go
        const beat = tick(given, 1);
        await settledTurns();
        const meanwhile = given.beaten.toSorted();
        given.hanging.clear();
        given.hung.get('ops')?.();
        await beat;

        // Then - dev ran both beside ops, ops its second once let go, and dev's two failures are each one line
        expect(meanwhile).toStrictEqual(['1 dev next', '1 dev sample', '1 ops sample']);
        expect(given.beaten).toContain('1 ops next');
        expect(given.told).toStrictEqual([
            'sample on dev failed: dev could not be beaten',
            'next on dev failed: dev could not be beaten',
        ]);
    });

    test('a job that runs past its bound is cut by its own timer with no other beat, told, and the next job runs', async () => {
        // Given - ops that hangs, with a job and a second after it
        const given = fleet((one) => [ran(one, 'sample'), ran(one, 'next')]);
        await tick(given, 0);
        given.hanging.add('ops');

        // When - a beat starts it, then 30 s pass with no beat
        const beat = tick(given, 1);
        await settledTurns();
        given.hanging.clear();
        await given.pass(boundMost - 1);
        const before = [...given.told];
        await given.pass(1);
        await beat;

        // Then - it was left alone to the last moment, cut at its bound, and the next one ran
        expect(before).toStrictEqual([]);
        expect(given.told).toStrictEqual(['sample on ops was cut at its bound of 30 s']);
        expect(given.beaten.filter((one) => one.includes('ops'))).toStrictEqual([
            '1 ops sample',
            'ops sample cut',
            '1 ops next',
        ]);
    });

    test('a job that reads is a reading: what it runs on a guest is given the time of one', async () => {
        // Given - a job that writes down the time its run is given
        const given: (number | undefined)[] = [];
        const job: Job = {
            every: 60,
            name: 'sample',
            run: async (context) => {
                given.push(readingWithin(context));
                await Promise.resolve();
            },
        };
        const machines = fleet(() => [job]);

        // When - the machines are seen, then beaten
        await tick(machines, 0);
        await tick(machines, 1);

        // Then - each run was given 2 s
        expect(given).toStrictEqual([2000, 2000]);
    });

    test('a machine whose lane a long action holds is not beaten, and is at the beat after it is let go', async () => {
        // Given - dev's lane held
        const given = fleet((one) => [ran(one, 'sample')]);
        given.held.add('dev');
        await tick(given, 0);

        // When - a beat passes, dev is let go, and another passes
        await tick(given, 1);
        given.held.clear();
        await tick(given, 2);

        // Then - dev waited for its lane, and ops did not wait for dev
        expect(given.beaten).toStrictEqual(['1 ops sample', '2 dev sample', '2 ops sample']);
    });

    test('a machine whose stop cannot be read is told it could not be beaten, and the others are beaten', async () => {
        // Given - dev's stop unreadable
        const given = fleet((one) => [ran(one, 'sample')]);
        const beats = new Beats({
            jobs: [ran(given, 'sample')],
            lane: { busy: () => false },
            names: async () => await Promise.resolve(['dev', 'ops']),
            stopped: async (_context, machine) =>
                machine === 'dev'
                    ? await Promise.reject(new Error('no answer'))
                    : await Promise.resolve(false),
        });

        // When - the machines are seen, then beaten
        await tick({ ...given, beats }, 0);
        await tick({ ...given, beats }, 1);

        // Then - dev is told, ops beaten
        expect(given.told).toStrictEqual(['dev could not be beaten: no answer']);
        expect(given.beaten).toStrictEqual(['1 ops sample']);
    });
});
