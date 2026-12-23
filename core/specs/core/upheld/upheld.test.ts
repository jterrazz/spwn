import { settled } from '@spwn/test/double';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineExtension, keepRunning } from '../../../extension/extension.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';
import { listed } from '../__setup__/tart.ts';

const minute = 60_000;

// value: an extension that keeps a machine running, off until it is turned on, as servers is.
const keeper = defineExtension({
    grants: [keepRunning],
    name: 'keeper',
    opt: true,
    space: 'machine',
    summary: 'Keep a machine running.',
});

const mac = (percent: number): ((line: string) => string | undefined) => {
    const source = percent === 100 ? 'AC Power' : 'Battery Power';
    return (line) =>
        ({
            '/usr/bin/pmset -g batt': `Now drawing from '${source}'\n -InternalBattery-0 (id=1)\t${String(percent)}%; discharging; present: true\n`,
            '/usr/sbin/sysctl -n hw.memsize': '68719476736\n',
        })[line];
};

// value: the configuration of a Linux guest of 4 GB, where the engine reads its size.
const sized = '{"os":"linux","cpuCount":4,"memorySize":4294967296}';

type Kept = { readonly on: Fleet; readonly tick: (minutes?: number) => Promise<void> };

// value: `dev` running and `lab` stopped on a Mac of 64 GB, and a tick of the engine's beats on a clock moved by hand.
async function kept(percent = 100): Promise<Kept> {
    let at = Date.parse('2026-12-22T12:00:00Z');
    const on = await fleet(devAndLab, {
        extensions: [keeper],
        guests: {
            ...debian([]),
            says: mac(percent),
        },
        world: { clock: { now: () => new Date(at) } },
    });
    for (const { name } of devAndLab) {
        const folder = join(on.home, leaf, 'vms/vms', name);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'config.json'), sized, { mode: 0o600 });
    }
    return {
        on,
        tick: async (minutes = 1) => {
            at += minutes * minute;
            const context = withMaintenance(background(), () => () => undefined);
            await on.core.beats.tick(context, at, () => undefined);
        },
    };
}

function crashed(on: Fleet, name: string): void {
    on.double.run({ argv: ['tart', 'stop', '--timeout', '0', name] });
}

// value: the machines the hypervisor itself says run.
const running = (on: Fleet): readonly string[] =>
    devAndLab.map((one) => one.name).filter((name) => listed(on.double, name) === true);

afterEach(settled);

describe('upheld', () => {
    afterEach(released);

    test('testAMachineStartedThenCrashedComesBack: a machine its owner started, kept by its own switch, is started again after it stops by itself', async () => {
        // Given - lab, started by its owner and kept
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');
        await on.run('machines', 'start', 'lab');

        // When - it stops by itself, and the engine looks
        crashed(on, 'lab');
        const down = running(on);
        await tick();

        // Then - it runs again
        expect([down, running(on)]).toStrictEqual([['dev'], ['dev', 'lab']]);
    });

    test('testAMachineItsOwnerStoppedStaysStopped: a stop is the last word, whatever time passes', async () => {
        // Given - lab, kept, started, then stopped by its owner
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');
        await on.run('machines', 'start', 'lab');
        await on.run('machines', 'stop', 'lab', '--yes');

        // When - an hour of looks passes
        for (let past = 0; past < 60; past += 10) {
            await tick(10);
        }

        // Then - it is still stopped
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testAMachineFromBeforeIsNotStartedByItself: a machine kept but never started since is left stopped', async () => {
        // Given - lab, stopped, whose record says no word, then kept
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');

        // When - the engine looks
        await tick();

        // Then - nothing started it
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testAChoiceForEveryMachineKeepsNone: a machine started and crashed, kept by a choice for all, stays stopped', async () => {
        // Given - lab, started, under a choice made for every machine
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--all');
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - the engine looks
        await tick();

        // Then - it is left stopped
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testAMachineNoSwitchKeepsIsLeft: a machine started and crashed, kept by nothing, stays stopped and is asked nothing', async () => {
        // Given - lab, started and never kept
        const { on, tick } = await kept();
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - the engine looks
        await tick();

        // Then - it is left stopped
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testALowBatteryIsSaidAsANeed: a kept machine that waits is listed with what it waits for', async () => {
        // Given - a Mac on battery at 12%, and lab kept, then crashed
        const { on, tick } = await kept(12);
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - the engine looks, and the needs are listed
        await tick();
        const [, needs] = await on.run('needs', 'list');

        // Then - it is stopped, and says why
        expect([running(on), needs.includes('this Mac is on its battery')]).toStrictEqual([
            ['dev'],
            true,
        ]);
    });
});
