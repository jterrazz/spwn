import { defineExtension } from '../../../extension/bind.ts';
import { keepRunning } from '../../../extension/extension.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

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

type Kept = { readonly on: Fleet; readonly tick: (minutes?: number) => Promise<void> };

// value: `dev` running and `lab` stopped on a Mac of 64 GB, and a tick of the engine's beats on a clock moved by hand.
async function kept(percent = 100): Promise<Kept> {
    let at = Date.parse('2026-12-22T12:00:00Z');
    const on = await fleet(devAndLab, {
        extensions: [keeper],
        guests: {
            answers: () => ({ errors: '', exit: 0, output: '' }),
            boots: true,
            says: mac(percent),
        },
        world: { clock: { now: () => new Date(at) } },
    });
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

async function running(on: Fleet): Promise<readonly string[]> {
    const [, listed] = await on.run('machines', 'list', '--json');
    const read = JSON.parse(listed) as { machines: { name: string; state: string }[] };
    return read.machines.filter((one) => one.state === 'running').map((one) => one.name);
}

describe('upheld', () => {
    afterEach(released);

    test('testAMachineStartedThenCrashedComesBack: a machine its owner started, kept by its own switch, is started again after it stops by itself', async () => {
        // Given - lab, started by its owner and kept
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');
        await on.run('machines', 'start', 'lab');

        // When - it stops by itself, and the engine looks
        crashed(on, 'lab');
        const down = await running(on);
        await tick();

        // Then - it runs again
        expect([down, await running(on)]).toStrictEqual([['dev'], ['dev', 'lab']]);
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
        expect(await running(on)).toStrictEqual(['dev']);
    });

    test('testAMachineFromBeforeIsNotStartedByItself: a machine kept but never started since is left stopped', async () => {
        // Given - lab, stopped, whose record says no word, then kept
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'keeper', '--machine', 'lab');

        // When - the engine looks
        await tick();

        // Then - nothing started it
        expect(await running(on)).toStrictEqual(['dev']);
    });

    test('testAMachineNoSwitchKeepsIsLeft: a machine started and crashed, kept by nothing, stays stopped and is asked nothing', async () => {
        // Given - lab, started and never kept
        const { on, tick } = await kept();
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - the engine looks
        await tick();

        // Then - it is left stopped
        expect(await running(on)).toStrictEqual(['dev']);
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
        expect([await running(on), needs.includes('this Mac is on its battery')]).toStrictEqual([
            ['dev'],
            true,
        ]);
    });
});
