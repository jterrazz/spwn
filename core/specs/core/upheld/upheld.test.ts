import { settled } from '@spwn/test/double';

import { crashed, kept, running } from '../__setup__/kept.ts';
import { released } from '../__setup__/machines.ts';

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
