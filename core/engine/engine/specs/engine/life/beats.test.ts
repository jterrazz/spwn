import { background } from '../../../../../kernel/confirmation/context.ts';
import { Beats, boundMost, idleEvery, watchedEvery } from '../../../internal/application/beats.ts';
import type { Job } from '../../../internal/application/life.ts';

// value: what a fleet of three machines is handed: `dev` and `ops` running, `lab` stopped; a machine named in `failing`
// fails its jobs, one in `hanging` never ends them until it is let go, and one in `held` has its lane held by a long
// action; each job run is written down by the moment of the tick that started it.
type Fleet = {
    readonly beats: Beats;
    readonly beaten: string[];
    readonly failing: Set<string>;
    readonly hanging: Set<string>;
    readonly held: Set<string>;
    readonly hung: Map<string, () => void>;
    readonly moment: { at: number };
};

function fleet(
    jobs: (given: Omit<Fleet, 'beats'>) => readonly Job[] = (given) => [ran(given, 'sample')],
): Fleet {
    const given = {
        beaten: [],
        failing: new Set<string>(),
        hanging: new Set<string>(),
        held: new Set<string>(),
        hung: new Map<string, () => void>(),
        moment: { at: 0 },
    };
    const beats = new Beats({
        jobs: jobs(given),
        lane: { busy: (machine) => given.held.has(machine) },
        names: async () => await Promise.resolve(['dev', 'lab', 'ops']),
        stopped: async (_context, machine) => await Promise.resolve(machine === 'lab'),
    });
    return { ...given, beats };
}

// value: a job of that name, run every `every` seconds when it says so, that writes down each run and fails or hangs as
// its machine is told to.
function ran(given: Omit<Fleet, 'beats'>, name: string, every?: number): Job {
    return {
        ...(every === undefined ? {} : { every }),
        name,
        run: async (context, machine) => {
            given.beaten.push(
                `${String(given.moment.at)} ${machine}${name === 'sample' ? '' : ` ${name}`}`,
            );
            if (given.hanging.has(machine)) {
                await new Promise<void>((resolve) => {
                    given.hung.set(machine, resolve);
                    context.signal.addEventListener('abort', () => {
                        given.beaten.push(`${String(given.moment.at)} ${machine} cut`);
                    });
                });
            }
            if (given.failing.has(machine)) {
                throw new Error(`${machine} could not be beaten`);
            }
        },
    };
}

async function tick(given: Fleet, at: number): Promise<void> {
    given.moment.at = at;
    await given.beats.tick(background(), at);
}

async function settledTurns(): Promise<void> {
    for (let turn = 0; turn < 20; turn += 1) {
        await Promise.resolve();
    }
}

describe('beats', () => {
    test('the cadence is the oracle’s: every 2 s while a window watches a machine, every minute otherwise', () => {
        // Given - the oracle's cadence (E/activity/tiers.go:12-13) and the longest a job may run (EXTENSION-ADAPTERS 6)
        // When - the engine's is read
        // Then - it is the same
        expect([watchedEvery, idleEvery, boundMost]).toStrictEqual([2000, 60_000, 30_000]);
    });

    test('a machine a window watches is beaten every 2 s, every other running machine every minute, a stopped one never', async () => {
        // Given - the three machines and a job due every 2 s, first seen at the start, then a page of dev read
        const given = fleet((one) => [ran(one, 'sample', 2)]);
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');

        // When - the clock ticks every second for a minute
        for (let at = 1000; at <= 60_000; at += 1000) {
            await tick(given, at);
        }

        // Then - dev is beaten every 2 s while its page was read in the last 10 s; ops once at the minute; lab never
        expect(given.beaten).toStrictEqual([
            '2000 dev',
            '4000 dev',
            '6000 dev',
            '8000 dev',
            '10000 dev',
            '60000 ops',
        ]);
    });

    test('a page of every machine read for one machine watches it; for all of them, or a page of no machine, none', async () => {
        // Given - the three machines seen at the start, then a page of every machine read for ops, and two that watch none
        const given = fleet();
        await tick(given, 0);
        given.beats.seen('machine/activity', 'ops');
        given.beats.seen('machine/activity', 'all');
        given.beats.seen('agent/agents', '');

        // When - the clock ticks at 2 s
        await tick(given, 2000);

        // Then - ops alone is beaten
        expect(given.beaten).toStrictEqual(['2000 ops']);
    });

    test('a job runs once its `every` passed on that machine, 60 s when it says none, however often the machine is beaten', async () => {
        // Given - a job due every 2 s, one due every 6 s and one that says nothing, on dev watched all along
        const given = fleet((one) => [ran(one, 'fast', 2), ran(one, 'slow', 6), ran(one, 'still')]);
        await tick(given, 0);

        // When - the clock ticks every 2 s for 12 s, dev's page read before each tick
        for (let at = 2000; at <= 12_000; at += 2000) {
            given.beats.seen('machine/dev/activity', '');
            await tick(given, at);
        }

        // Then - the fast job ran at every beat, the slow one every 6 s, the still one once
        expect(given.beaten).toStrictEqual([
            '2000 dev fast',
            '2000 dev slow',
            '2000 dev still',
            '4000 dev fast',
            '6000 dev fast',
            '8000 dev fast',
            '8000 dev slow',
            '10000 dev fast',
            '12000 dev fast',
        ]);
    });

    test('a job that does not apply to the machine is not run there, and runs where it does', async () => {
        // Given - a job that applies to ops alone, both machines watched
        const given = fleet((one) => [
            {
                ...ran(one, 'sample', 2),
                applies: async (_context, machine) => await Promise.resolve(machine === 'ops'),
            },
        ]);
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s
        await tick(given, 2000);

        // Then - ops alone ran it
        expect(given.beaten).toStrictEqual(['2000 ops']);
    });

    test('a machine still beating is not beaten again, machines are beaten side by side, and a job that fails stops no other', async () => {
        // Given - dev failing, ops that hangs, both watched, each with a job due every 2 s and a second after it
        const given = fleet((one) => [ran(one, 'sample', 30), ran(one, 'next', 30)]);
        given.failing.add('dev');
        given.hanging.add('ops');
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s, without waiting for ops, then at 4 s, then ops ends
        given.moment.at = 2000;
        const first = given.beats.tick(background(), 2000);
        await settledTurns();
        await tick(given, 4000);
        given.hanging.clear();
        given.hung.get('ops')?.();
        await first;

        // Then - dev ran both its jobs though the first failed, beside ops, which ran its second only once let go
        expect(given.beaten.toSorted()).toStrictEqual([
            '2000 dev',
            '2000 dev next',
            '2000 ops',
            '4000 ops next',
        ]);
    });

    test('a job that runs past its bound is cut, counts as failed, and the next job of the machine runs', async () => {
        // Given - ops that hangs, watched, with a job due every 2 s and a second after it
        const given = fleet((one) => [ran(one, 'sample', 2), ran(one, 'next', 60)]);
        given.hanging.add('ops');
        await tick(given, 0);
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s without waiting, then at 4 s, past the job's bound of 2 s
        given.moment.at = 2000;
        const first = given.beats.tick(background(), 2000);
        await settledTurns();
        given.hanging.clear();
        await tick(given, 4000);
        await first;

        // Then - the hung job was cut at 4 s, and the next one ran at once
        expect(given.beaten).toStrictEqual(['2000 ops', '4000 ops cut', '4000 ops next']);
    });

    test('a machine whose lane a long action holds is not beaten until it is let go', async () => {
        // Given - dev and ops watched, dev's lane held
        const given = fleet((one) => [ran(one, 'sample', 2)]);
        given.held.add('dev');
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s, then dev is let go and it ticks at 4 s
        await tick(given, 2000);
        given.held.clear();
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');
        await tick(given, 4000);

        // Then - dev waited for its lane; ops did not wait for dev
        expect(given.beaten.toSorted()).toStrictEqual(['2000 ops', '4000 dev', '4000 ops']);
    });

    test('the machines are asked one list at a time, cut at its bound, so a list that never answers piles no tick up', async () => {
        // Given - a fleet whose list of machines never answers, each ask counted
        let asked = 0;
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                asked += 1;
                return await Promise.withResolvers<readonly string[]>().promise;
            },
            stopped: async () => await Promise.resolve(false),
        });

        // When - the clock ticks every second for 10 s, waiting for none, then once more at the bound
        const ended: number[] = [];
        const ticks = [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000].map(async (at) => {
            await beats.tick(background(), at);
            ended.push(at);
        });
        await settledTurns();
        const waiting = [asked, ended.length];
        const bound = beats.tick(background(), 10_000);
        await Promise.all([...ticks, bound]);

        // Then - one list was asked while it hung, no tick ended before the bound, and every one ended at it
        expect([waiting, asked, ended.length]).toStrictEqual([[1, 0], 1, 10]);
    });

    test('a page read while the machines are being listed still watches its machine', async () => {
        // Given - a fleet whose first list of machines answers only once let go
        const listing = Promise.withResolvers<readonly string[]>();
        const beaten: string[] = [];
        const beats = new Beats({
            jobs: [
                {
                    every: 2,
                    name: 'sample',
                    run: async (_context, machine) => {
                        beaten.push(machine);
                        await Promise.resolve();
                    },
                },
            ],
            lane: { busy: () => false },
            names: async () => await listing.promise,
            stopped: async () => await Promise.resolve(false),
        });

        // When - the first tick waits for the list, dev's page is read meanwhile, then the list answers and 2 s pass
        const first = beats.tick(background(), 0);
        await settledTurns();
        beats.seen('machine/dev/activity', '');
        listing.resolve(['dev', 'ops']);
        await first;
        await beats.tick(background(), 2000);

        // Then - dev is watched, so beaten at 2 s; ops is not
        expect(beaten).toStrictEqual(['dev']);
    });

    test('a job that fails or is cut is told by its name, its machine and why, and the beat goes on', async () => {
        // Given - dev failing, ops that hangs, both watched, each with a job due every 2 s
        const given = fleet((one) => [ran(one, 'sample', 2)]);
        given.failing.add('dev');
        given.hanging.add('ops');
        const told: string[] = [];
        const tell = (said: string): void => {
            told.push(said);
        };
        await given.beats.tick(background(), 0);
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s without waiting for ops, then at 4 s, past the job's bound
        given.moment.at = 2000;
        const first = given.beats.tick(background(), 2000, tell);
        await settledTurns();
        given.hanging.clear();
        given.moment.at = 4000;
        await given.beats.tick(background(), 4000, tell);
        await first;

        // Then - dev's failure and ops's cut are each one line, and dev was beaten again at 4 s
        expect(told.toSorted()).toStrictEqual([
            'sample on dev failed: dev could not be beaten',
            'sample on dev failed: dev could not be beaten',
            'sample on ops was cut at its bound of 2 s',
        ]);
    });

    test('a machine whose stop cannot be read is told it could not be beaten, and the others are beaten', async () => {
        // Given - dev and ops watched, dev's stop unreadable
        const beaten: string[] = [];
        const beats = new Beats({
            jobs: [
                {
                    every: 2,
                    name: 'sample',
                    run: async (_context, machine) => {
                        beaten.push(machine);
                        await Promise.resolve();
                    },
                },
            ],
            lane: { busy: () => false },
            names: async () => await Promise.resolve(['dev', 'ops']),
            stopped: async (_context, machine) =>
                machine === 'dev'
                    ? await Promise.reject(new Error('no answer'))
                    : await Promise.resolve(false),
        });
        const told: string[] = [];
        await beats.tick(background(), 0);
        beats.seen('machine/dev/activity', '');
        beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s
        await beats.tick(background(), 2000, (said) => {
            told.push(said);
        });

        // Then - dev is told, ops beaten
        expect([told, beaten]).toStrictEqual([['dev could not be beaten: no answer'], ['ops']]);
    });

    test('a list of the machines that answers after its cut changes nothing: the names a later list gave are kept', async () => {
        // Given - a fleet whose first list answers only once let go, after its cut, and every later one at once
        const late = Promise.withResolvers<readonly string[]>();
        let lists = 0;
        const asked: string[] = [];
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return lists === 1 ? await late.promise : await Promise.resolve(['dev']);
            },
            stopped: async (_context, machine) => {
                asked.push(machine);
                return await Promise.resolve(false);
            },
        });

        // When - the first list is cut at 10 s, a second answers at 20 s, the first answers late, dev watched after
        const first = beats.tick(background(), 0);
        await settledTurns();
        await beats.tick(background(), 10_000);
        await first;
        beats.seen('machine/dev/activity', '');
        await beats.tick(background(), 20_000);
        await settledTurns();
        late.resolve(['ghost']);
        await settledTurns();
        for (const at of [22_000, 24_000]) {
            beats.seen('machine/dev/activity', '');
            await beats.tick(background(), at);
            await settledTurns();
        }

        // Then - dev, as the second list said, is beaten at 24 s
        expect(asked).toStrictEqual(['dev']);
    });

    test('a list cut while a newer one is asked never lets a third run beside the newer one', async () => {
        // Given - a fleet whose lists never answer, each counted
        let lists = 0;
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return await Promise.withResolvers<readonly string[]>().promise;
            },
            stopped: async () => await Promise.resolve(false),
        });

        // When - the first list is cut at 10 s by a tick that asks a newer one for a page read meanwhile, then 1 s passes
        const first = beats.tick(background(), 0);
        await settledTurns();
        beats.seen('machine/dev/activity', '');
        await beats.tick(background(), 10_000);
        await first;
        await settledTurns();
        await beats.tick(background(), 11_000);
        await settledTurns();

        // Then - two lists were asked, never a third beside the second
        expect(lists).toBe(2);
    });
});
