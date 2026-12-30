import { over } from '@spwn/core/engine/engine';
import type { Machinery } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { activity } from '@spwn/extensions/activity';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beating, firstBeat } from '../beating.ts';

// value: what a Linux guest answers the one script Activity's meter runs in it, each part closed by its mark: four processors with eight things to run, half
// of its memory free, its disk nearly full, and constant counts written and received.
const inside = [
    ['kernel', 'Linux\n'],
    ['processors', '4\n'],
    ['load', '8.00 4.00 2.00 3/200 4242\n'],
    ['memory', 'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n'],
    [
        'disk',
        'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda 10485760 9728000 757760 93% /\n',
    ],
    ['written', '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0\n'],
    ['received', 'Inter-|\n face |\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n'],
]
    .map(([part, said]) => `${String(said)}\n== ${String(part)} 0\n`)
    .join('');

// value: the machinery of the proof: one running Linux guest, `dev`, that answers the meter and nothing else.
const machinery: Machinery = {
    fleet: () => ({
        locate: async (_context, name) => {
            if (name !== 'dev') {
                throw new Error(`no machine ${name}`);
            }
            return await Promise.resolve(name);
        },
        names: async () => await Promise.resolve(['dev']),
        run: async (_context, _machine, command) =>
            await Promise.resolve(
                command[0] === '/bin/sh' ? { exit: 0, output: inside } : { exit: 127, output: '' },
            ),
        stopped: async () => await Promise.resolve(false),
        system: async () => await Promise.resolve('linux'),
    }),
};

const made: string[] = [];
const closing: (() => Promise<void>)[] = [];

afterEach(async () => {
    for (const close of closing.splice(0)) {
        await close();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the engine over Activity alone, its memory in a folder of the proof's own, its clock the one its beats are
// told, and asked as the command line asks it: its exit, and how many samples Activity's page of dev draws.
async function sampling(): Promise<{
    readonly run: (...args: readonly string[]) => Promise<number>;
    readonly samples: () => Promise<number>;
    readonly tick: (at: number) => Promise<void>;
}> {
    const moment = { at: 0 };
    const started = { pid: 0, since: '', socket: '' };
    const core = over(
        { clock: { now: () => new Date(moment.at) }, started },
        machinery,
        activity(),
    );
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'sampled-'));
    made.push(scratch);
    const state = join(scratch, 'state');
    const told = await createSystem(kernel).opened(state, scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    closing.push(await core.remember(folder, told.local.uid));
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        run: async (...args) => {
            const [exit] = await program.told(background(), args);
            return exit;
        },
        samples: async () => {
            const [exit, answered] = await program.told(background(), [
                'activity',
                'show',
                '--on',
                'dev',
            ]);
            if (exit !== 0) {
                throw new Error(`activity show: exit ${String(exit)}`);
            }
            return [...answered.matchAll(/"busy":\d/gu)].length;
        },
        tick: async (at) => {
            moment.at = at;
            await core.beats.tick(background(), at);
        },
    };
}

// value: a clock held by the proof: a wait moves it by what it was asked, at once, and ends the run once it reached
// `until`; each tick is written down at the moment it was given, and one handed `slow` ends only once let go.
function clocked(until: number): {
    readonly clock: Parameters<typeof beating>[2];
    readonly context: ReturnType<typeof background>;
    readonly waits: readonly number[];
} {
    const [context, end] = withCancel(background());
    const waits: number[] = [];
    let now = 0;
    return {
        clock: {
            now: () => now,
            wait: async (ms) => {
                waits.push(ms);
                now += ms;
                if (now >= until) {
                    end();
                }
                await Promise.resolve();
            },
        },
        context,
        waits,
    };
}

describe('beating', () => {
    test('the engine sleeps a minute from one beat to the next, and wakes for nothing between', async () => {
        // Given - a clock that ends the run once four waits passed, each wait counted
        const { clock, context, waits } = clocked(firstBeat + 180_000);
        const ticks: number[] = [];

        // When - the engine beats until it ends
        const beats = {
            every: 60_000,
            tick: async (_context: unknown, at: number) => {
                ticks.push(at);
                await Promise.resolve();
            },
        };
        await beating(context, beats, clock);

        // Then - one tick a wake, the first soon after the engine opened, the one at the end not given
        expect(waits).toStrictEqual([1000, 60_000, 60_000, 60_000]);
        expect(ticks).toStrictEqual([1000, 61_000, 121_000]);
    });

    test('a tick that does not end holds no other back, and the end waits for it', async () => {
        // Given - a first tick that ends only once let go, then quick ones, until the fourth
        const { clock, context } = clocked(firstBeat + 180_000);
        const ticks: number[] = [];
        const slow = Promise.withResolvers<undefined>();

        // When - the engine beats, the slow tick let go once the run ended
        let ended = false;
        const beats = {
            every: 60_000,
            tick: async (_context: unknown, at: number) => {
                ticks.push(at);
                if (at === 1000) {
                    await slow.promise;
                }
            },
        };
        const running = (async () => {
            await beating(context, beats, clock);
            ended = true;
        })();
        for (let turn = 0; turn < 100; turn += 1) {
            await Promise.resolve();
        }
        const before = [ended, [...ticks]];
        slow.resolve(undefined);
        await running;

        // Then - every tick was given while the first hung, and the run ended only after it
        expect([before, ended]).toStrictEqual([[false, [1000, 61_000, 121_000]], true]);
    });

    test('what a beat tells of a job that failed is a line of the engine’s log', async () => {
        // Given - a clock that ends the run at 2 s, and beats whose job fails at each tick
        const { clock, context } = clocked(2000);
        const lines: string[] = [];

        // When - the engine beats until it ends, its log held by the proof
        const beats = {
            every: 60_000,
            tick: async (_context: unknown, _at: number, told: (said: string) => void) => {
                told('example.greet on dev failed: dev could not be beaten');
                await Promise.resolve();
            },
        };
        await beating(context, beats, clock, {
            write: (line) => {
                lines.push(line);
            },
        });

        // Then - one line, about the beat, saying the job, the machine and why
        expect(lines.map((line) => line.split('\t').slice(1))).toStrictEqual([
            ['beat', 'example.greet on dev failed: dev could not be beaten\n'],
        ]);
    });

    test('the engine’s own clock samples a running machine at each beat, and Activity draws its page from the samples', async () => {
        // Given - the engine over Activity and one Linux guest, seen at the start, never sampled
        const { samples, tick } = await sampling();
        await tick(0);
        const before = await samples();

        // When - the clock beats it twice, a minute apart, as it beats a machine no window watches
        await tick(60_000);
        await tick(120_000);

        // Then - the page draws the two samples the beats took
        expect([before, await samples()]).toStrictEqual([0, 2]);
    });

    test('a machine whose Activity is switched off is not sampled by the clock', async () => {
        // Given - the engine over Activity, its switch turned off for dev
        const { run, samples, tick } = await sampling();
        await tick(0);
        const off = await run('extensions', 'off', 'activity', '--machine', 'dev');

        // When - the clock beats it twice, then Activity is turned on again to read its page
        await tick(60_000);
        await tick(120_000);
        await run('extensions', 'on', 'activity', '--machine', 'dev');

        // Then - no sample was taken
        expect([off, await samples()]).toStrictEqual([0, 0]);
    });
});
