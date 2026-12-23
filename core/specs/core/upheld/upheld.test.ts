import { servers } from '@spwn/extensions/servers';
import { settled } from '@spwn/test/double';

import { crashed, kept, running } from '../__setup__/kept.ts';
import { released } from '../__setup__/machines.ts';

afterEach(settled);

// value: a Library whose one file is what `line` says when it is read, as a commit made elsewhere changes it.
const followed = (line: () => string) => () => ({
    library: async () =>
        await Promise.resolve([
            new TextEncoder().encode(`kind: machinefile\n${line()}`),
            true,
            'a'.repeat(40),
        ] as const),
});

const soon = 'It is stopped. Spwn starts it within a minute.';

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

    test('testALineThatArrivesInAFollowedFileStartsNothing: it keeps the machine only once its owner approves it here', async () => {
        // Given - lab, started by its owner and crashed, following a file that says nothing of servers
        let line = '';
        const { on, tick } = await kept(100, {
            besides: followed(() => line),
            extensions: [servers()],
        });
        await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - a commit made elsewhere says it is a server, an hour of looks passes, then its owner enables it here
        line = 'extensions:\n  servers: on\n';
        for (let past = 0; past < 60; past += 10) {
            await tick(10);
        }
        const [, marked] = await on.run('servers', 'list', '--on', 'lab');
        const alone = running(on);
        const [approved] = await on.run('servers', 'enable', '--on', 'lab', '--confirm', 'lab');
        await tick();

        // Then - the file marked it and started nothing, and it runs at the look after the enable
        expect([marked.includes('"kept":"unapproved"'), alone]).toStrictEqual([true, ['dev']]);
        expect([approved, running(on)]).toStrictEqual([0, ['dev', 'lab']]);
    });

    test('testAnEnableSaysWhatTheNextLookDoes: started then crashed it says it starts and it does; stopped by its owner it says it does not', async () => {
        // Given - lab, started by its owner, and no server
        const { on, tick } = await kept(100, { extensions: [servers()] });
        const enable = ['servers', 'enable', '--on', 'lab'];
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - an enable is foretold and made, and the engine looks
        const [, plan] = await on.run(...enable, '--plan');
        const [, answer] = await on.run(...enable, '--confirm', 'lab');
        await tick();
        const started = running(on);

        // When - it is made a server no longer, stopped by its owner, then enabled again
        await on.run('servers', 'disable', '--on', 'lab', '--yes');
        await on.run('machines', 'stop', 'lab', '--yes');
        const [, left] = await on.run(...enable, '--plan');
        await on.run(...enable, '--confirm', 'lab');
        await tick();

        // Then - each plan says what the look then did
        expect([plan.includes(soon), answer.includes(soon), started]).toStrictEqual([
            true,
            true,
            ['dev', 'lab'],
        ]);
        expect([
            left.includes('Start nothing now'),
            left.includes(soon),
            running(on),
        ]).toStrictEqual([true, false, ['dev']]);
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
