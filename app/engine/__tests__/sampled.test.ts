import { over } from '@spwn/core/engine/engine';
import type { Spaces } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { activity } from '@spwn/extensions/activity';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// value: what a Linux guest answers each command Activity's meter asks: four processors with eight things to run, half
// of its memory free, its disk nearly full, and constant counts written and received.
const inside: Readonly<Record<string, string>> = {
    'cat /proc/diskstats': '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0\n',
    'cat /proc/loadavg': '8.00 4.00 2.00 3/200 4242\n',
    'cat /proc/meminfo': 'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n',
    'cat /proc/net/dev': 'Inter-|\n face |\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n',
    'df -Pk /':
        'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda 10485760 9728000 757760 93% /\n',
    nproc: '4\n',
    'uname -s': 'Linux\n',
};

// value: the space of the proof: one running Linux guest, `dev`, that answers the meter and nothing else.
const spaces: Spaces = {
    fleet: () => ({
        locate: async (_context, name) => {
            if (name !== 'dev') {
                throw new Error(`no machine ${name}`);
            }
            await Promise.resolve();
        },
        names: async () => await Promise.resolve(['dev']),
        run: async (_context, _machine, command) => {
            const output = inside[command.join(' ')];
            return await Promise.resolve(
                output === undefined ? { exit: 127, output: '' } : { exit: 0, output },
            );
        },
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

// value: the engine over Activity alone, its memory in a folder of the proof's own, its clock the one the beats are
// told, and asked as the command line asks it.
async function engine(): Promise<{
    readonly samples: () => Promise<number>;
    readonly run: (...args: readonly string[]) => Promise<number>;
    readonly tick: (at: number) => Promise<void>;
}> {
    const moment = { at: 0 };
    const core = over(
        { clock: { now: () => new Date(moment.at) }, started: { pid: 0, since: '', socket: '' } },
        spaces,
        activity(),
    );
    const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'sampled-'));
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
    const asked = async (...args: readonly string[]): Promise<readonly [number, string]> => {
        const [exit, answered] = await program.told(background(), args);
        return [exit, answered];
    };
    return {
        run: async (...args) => {
            const [exit] = await asked(...args);
            return exit;
        },
        samples: async () => {
            const [exit, answered] = await asked('activity', 'show', '--on', 'dev');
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

describe('sampled', () => {
    test('the engine’s own clock samples a running machine at each beat, and Activity draws its page from the samples', async () => {
        // Given - the engine over Activity and one Linux guest, seen at the start, never sampled
        const { samples, tick } = await engine();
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
        const { run, samples, tick } = await engine();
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
