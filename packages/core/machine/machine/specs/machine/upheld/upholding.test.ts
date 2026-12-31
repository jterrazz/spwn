import { background, withTurns } from '../../../../../kernel/confirmation/context.ts';
import { noMemory } from '../../../contract/modes.ts';
import { Upholding } from '../../../internal/application/upholding.ts';
import type { Asked, Upholds } from '../../../internal/application/upholds.ts';
import type { Word } from '../../../internal/domain/upheld.ts';

const minute = 60_000;

type Guest = { asked: boolean; id: string; memory: number; runs: boolean; word?: undefined | Word };

// value: a Mac of the proof: its clock, moved by hand, its machines, its memory, whether its engine is held by an act,
// what each start does, and what was started, told and written.
class Bench {
    at = Date.parse('2026-12-22T12:00:00Z');
    busy = false;
    // value: a machine an act of its owner holds, as a start told to wait does.
    held = '';
    memory = 16_384;
    percent = 100;
    fails = false;
    // value: whether the room a start needs was taken since it was looked at.
    full = false;
    // value: what the last start has to tell the owner of the machine.
    note?: string;
    readonly events: string[] = [];
    // value: what happens as the turn is taken, after the look and before everything is read again.
    taken?: () => void;
    readonly guests: Guest[];
    readonly upholding: Upholding;

    constructor(...guests: readonly (Partial<Guest> & { readonly id: string })[]) {
        this.guests = guests.map((one) => ({
            asked: true,
            memory: 4096,
            runs: false,
            word: 'running',
            ...one,
        }));
        const given: Upholds = {
            asked: async () =>
                await Promise.resolve(
                    this.guests.map(({ id, word }): Asked => ({
                        creation: `${id}@1`,
                        id,
                        name: id,
                        word,
                    })),
                ),
            clock: () => new Date(this.at),
            ground: async () =>
                await Promise.resolve({
                    memory: this.memory,
                    power: { battery: this.percent < 100, percent: this.percent },
                }),
            journal: async (_context, name, ended, { actor }) => {
                this.events.push(`${actor} ${name}${ended === undefined ? '' : ' failed'}`);
                await Promise.resolve();
            },
            machines: async () =>
                await Promise.resolve(
                    this.guests.map(({ id, runs }) => ({
                        ephemeral: false,
                        id,
                        name: id,
                        state: runs ? 'running' : 'stopped',
                    })),
                ),
            say: async (_context, id, word) => {
                this.guest(id).word = word;
                await Promise.resolve();
            },
            sized: async (_context, id) => await Promise.resolve(this.guest(id).memory),
            start: async (_context, id, heard) => {
                this.events.push(`start ${id}`);
                await Promise.resolve();
                if (this.fails) {
                    throw new Error('no boot');
                }
                if (this.full) {
                    return noMemory.of(`${id}: needs 4 GB, 0 GB are free; dev holds 12 GB`);
                }
                this.guest(id).runs = true;
                if (this.note !== undefined) {
                    heard(this.note);
                }
                return;
            },
            warn: (title) => {
                this.events.push(`told: ${title}`);
            },
        };
        this.upholding = new Upholding(given);
    }

    guest(id: string): Guest {
        const found = this.guests.find((one) => one.id === id);
        if (found === undefined) {
            throw new Error(id);
        }
        return found;
    }

    // value: the clock moved, then one tick, and what it did.
    async tick(minutes = 0): Promise<readonly string[]> {
        this.at += minutes * minute;
        const before = this.events.length;
        const context = withTurns(background(), (taking, id, work) => {
            if (this.busy || this.held === id) {
                return;
            }
            this.events.push(`turn of ${id} ${String(work.includes('kept running'))}`);
            this.taken?.();
            return {
                context: taking,
                release: () => {
                    this.events.push('turn over');
                },
            };
        });
        await this.upholding.tick(
            context,
            async (_context, id) => await Promise.resolve(this.guest(id).asked),
            () => undefined,
        );
        return this.events.slice(before);
    }

    // value: how many times a machine was started, ticked once a minute for a span.
    async starts(minutes: number): Promise<number> {
        const before = this.events.filter((one) => one.startsWith('start ')).length;
        for (let past = 0; past < minutes; past += 1) {
            await this.tick(1);
        }
        return this.events.filter((one) => one.startsWith('start ')).length - before;
    }
}

const started = (id: string): readonly string[] => [
    `turn of ${id} true`,
    `start ${id}`,
    'upkeep machines.start',
    'turn over',
];

describe('upholding', () => {
    test('testAKeptMachineIsStartedAsTheEngineOpensAndAfterItStopped: at the first look, and at the first look after a crash', async () => {
        // Given - a machine kept running, stopped as the engine opens
        const bench = new Bench({ id: 'web' });

        // When - the engine looks, then the machine dies an hour later
        const opening = await bench.tick();
        await bench.starts(60);
        bench.guest('web').runs = false;
        const crashed = await bench.tick(1);

        // Then - it is started each time, under the turn, with its line in the journal
        expect([opening, crashed]).toStrictEqual([started('web'), started('web')]);
    });

    test('a start nobody watches that changed the password of a machine tells its owner', async () => {
        // Given - a kept machine whose start changes its password
        const bench = new Bench({ id: 'web' });
        bench.note = 'its user admin has a random one';

        // When - the engine looks
        const got = await bench.tick();

        // Then - it is started, and its owner is told
        expect(got).toStrictEqual([
            'turn of web true',
            'start web',
            'told: web: its password',
            'upkeep machines.start',
            'turn over',
        ]);
    });

    test.each([
        ['its owner stopped it', { word: 'stopped' as const }],
        ['its owner never asked it to run', { word: undefined }],
        ['no switch of its own keeps it', { asked: false }],
        ['it runs', { runs: true }],
    ])('testNothingIsStartedWhen: %s', async (_, one) => {
        // Given - that machine
        const bench = new Bench({ id: 'web', ...one });

        // When - a day passes
        const starts = await bench.starts(24 * 60);

        // Then - it is never started, and the turn is never taken
        expect([starts, bench.events]).toStrictEqual([0, []]);
    });

    test.each([
        ['its owner stopped it', { word: 'stopped' as const }],
        ['its switch was turned off', { asked: false }],
        ['its owner started it', { runs: true }],
    ])('testWhatChangedSinceTheLookIsObeyed: %s as the turn was taken', async (_, changed) => {
        // Given - a machine due, that changes between the look and the turn
        const bench = new Bench({ id: 'web' });
        bench.taken = () => {
            Object.assign(bench.guest('web'), changed);
        };

        // When - the engine looks
        const got = await bench.tick();

        // Then - the turn is taken, and nothing is started
        expect(got).toStrictEqual(['turn of web true', 'turn over']);
    });

    test('testATurnHeldIsNoTry: it is looked at again at the next beat, never said in the past, and no try is spent', async () => {
        // Given - a machine whose first start failed, due again while an act holds the engine
        const bench = new Bench({ id: 'web' });
        bench.fails = true;
        await bench.tick();
        bench.fails = false;
        bench.busy = true;
        await bench.tick(1);

        // When - half a minute passes, asked about each second, then the act ends and the next beat comes
        const said: string[] = [];
        for (let second = 0; second < 30; second += 1) {
            bench.at += 1000;
            const { next } = await bench.upholding.upheld(background(), 'web', false);
            said.push(next);
        }
        const now = new Date(bench.at).toISOString();
        bench.busy = false;
        const got = await bench.tick(0.5);

        // Then - the next try was never said in the past, and it is started then
        expect(said.filter((next) => next <= now)).toStrictEqual([]);
        expect(got).toStrictEqual(started('web'));
    });

    test('a kept machine whose turn is held stops no other one, and is started once it is free', async () => {
        // Given - two machines kept running, the first held by a start that waits
        const bench = new Bench({ id: 'a' }, { id: 'b' });
        bench.held = 'a';

        // When - the engine looks, then the first is free
        const during = await bench.tick();
        bench.held = '';
        const after = await bench.tick(1);

        // Then - the second is started at once, and the first at the next look
        expect([during, after]).toStrictEqual([started('b'), started('a')]);
    });

    test('the machines owed their room are those kept that should run, and none its owner stopped', async () => {
        // Given - a kept machine that runs, and one nothing keeps, once they were looked at
        const bench = new Bench({ id: 'dev', runs: true }, { asked: false, id: 'web' });
        await bench.tick();
        const before = await bench.upholding.owed(background());

        // When - its owner stops it
        await bench.upholding.said(background(), 'dev', 'stopped');

        // Then - it is owed its room before, and none is after, with no look between the two
        expect([[...before], [...(await bench.upholding.owed(background()))]]).toStrictEqual([
            ['dev'],
            [],
        ]);
    });

    test('testAMachineThatDoesNotStayUpIsToldOnceThenTriedEveryHour: five tries close together, one notice, one try an hour', async () => {
        // Given - a machine whose every start fails
        const bench = new Bench({ id: 'web' });
        bench.fails = true;

        // When - the first hour passes, then a day
        await bench.tick();
        const close = await bench.starts(51);
        const told = bench.events.filter((one) => one.startsWith('told'));
        const needed = await bench.upholding.down(background(), 'web');
        const owed = await bench.upholding.owed(background());
        const day = await bench.starts(24 * 60);

        // Then - five tries and one notice, then one try an hour with no other, the need standing and no room held
        expect([
            close,
            told,
            needed.map((one) => one.says.includes('does not stay up')),
            day,
            bench.events.filter((one) => one.startsWith('told')).length + owed.size,
        ]).toStrictEqual([4, ['told: web does not stay up'], [true], 24, 1]);
    });

    test('testAStartOfItsOwnerForgetsTheTries: the next stop by itself is tried at once', async () => {
        // Given - a machine tried until every hour
        const bench = new Bench({ id: 'web' });
        bench.fails = true;
        await bench.tick();
        await bench.starts(60);

        // When - its owner starts it, and it dies again
        await bench.upholding.said(background(), 'web', 'running');
        bench.fails = false;
        const got = await bench.tick(1);

        // Then - it is started at the next look, and it needs nothing
        expect([got, await bench.upholding.down(background(), 'web')]).toStrictEqual([
            started('web'),
            [],
        ]);
    });

    test('testServersAreStartedOneAtATimeAndTheMemoryReadBeforeEach: the one there is no room for waits, with no try spent', async () => {
        // Given - three machines of 4 GB on a Mac of 12 GB
        const bench = new Bench({ id: 'a' }, { id: 'b' }, { id: 'c' });
        bench.memory = 12_288;

        // When - the engine opens, then a day passes
        const opening = await bench.tick();
        const day = await bench.starts(24 * 60);
        const waiting = await bench.upholding.upheld(background(), 'c', false);
        const [need] = await bench.upholding.down(background(), 'c');

        // When - one is stopped by its owner
        await bench.upholding.said(background(), 'a', 'stopped');
        bench.guest('a').runs = false;
        const room = await bench.tick(1);

        // Then - two started, one after the other; the third waited, said why, and started once there was room
        expect([
            opening,
            day,
            waiting.next,
            waiting.why.startsWith('too little memory'),
            need?.says.startsWith('it is kept running and is stopped: too little memory'),
            room,
        ]).toStrictEqual([
            [...started('a'), ...started('b'), 'turn of c true', 'turn over'],
            0,
            '',
            true,
            true,
            started('c'),
        ]);
    });

    test('a kept machine alone starts, though it is as big as the Mac', async () => {
        // Given - a machine of 16 GB on a Mac of 16 GB
        const bench = new Bench({ id: 'web', memory: 16_384 });

        // Then - it is started
        await expect(bench.tick()).resolves.toStrictEqual(started('web'));
    });

    test('a machine whose room was taken as it was started waits for it, with no try spent and nothing told', async () => {
        // Given - a kept machine that finds its room taken at each start
        const bench = new Bench({ id: 'web' });
        bench.full = true;

        // When - a day passes, then there is room
        await bench.starts(24 * 60);
        const [need] = await bench.upholding.down(background(), 'web');
        const told = bench.events.filter((one) => /^(?:told|upkeep)/v.test(one));
        bench.full = false;
        const room = await bench.tick(1);

        // Then - it said who holds the room, and started at the next look
        expect([need?.says.includes('dev holds 12 GB'), told, room]).toStrictEqual([
            true,
            [],
            started('web'),
        ]);
    });

    test('testALowBatteryIsWaitedOut: nothing is started at 20% on battery, and it starts at the look after it is plugged in', async () => {
        // Given - a Mac on battery at 20%
        const bench = new Bench({ id: 'web' });
        bench.percent = 20;

        // When - three hours pass, then it is charged
        await bench.tick();
        const low = await bench.starts(180);
        bench.percent = 100;
        const charged = await bench.tick(1);

        // Then - it waited without a try, then started at once
        expect([low, charged]).toStrictEqual([0, started('web')]);
    });

    test('testAKeepAsksARunningMachineAlone: a machine that runs is said wanted running, one that is stopped is left so', async () => {
        // Given - one that runs and one that is stopped, of which nothing was asked
        const bench = new Bench(
            { id: 'up', runs: true, word: undefined },
            { id: 'down', word: undefined },
        );

        // When - both are asked to be kept
        const up = await bench.upholding.upheld(background(), 'up', true);
        const down = await bench.upholding.upheld(background(), 'down', true);

        // Then - only the one that runs is
        expect([up.word, down.word, await bench.starts(5)]).toStrictEqual(['running', '', 0]);
    });
});
