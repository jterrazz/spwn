import { settled } from '@spwn/test/double';

import { crashed, enable, kept, running } from '../__setup__/kept.ts';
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

    test('testAMachineStartedThenCrashedComesBack: a machine its owner started, kept by a yes, is started again after it stops by itself', async () => {
        // Given - lab, started by its owner and kept
        const { on, tick } = await kept();
        await enable(on);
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
        await enable(on);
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
        await enable(on);

        // When - the engine looks
        await tick();

        // Then - nothing started it
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testASwitchKeepsNone: a machine started and crashed, a server by a choice for all and by a switch of its own with no yes, stays stopped', async () => {
        // Given - lab, started, a server by both switches
        const { on, tick } = await kept();
        await on.run('extensions', 'on', 'servers', '--all');
        await on.run('extensions', 'on', 'servers', '--machine', 'lab');
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - the engine looks
        await tick();

        // Then - it is left stopped
        expect(running(on)).toStrictEqual(['dev']);
    });

    test('testALineThatArrivesInAFollowedFileStartsNothing: it keeps the machine only once a person says yes to it', async () => {
        // Given - lab, started by its owner and crashed, following a file that says nothing of servers
        let line = '';
        const { on, tick } = await kept(100, { besides: followed(() => line) });
        await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - a commit made elsewhere says it is a server, an hour of looks passes, then a person enables it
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
        const { on, tick } = await kept();
        const asked = ['servers', 'enable', '--on', 'lab'];
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - an enable is foretold and made, and the engine looks
        const [, plan] = await on.run(...asked, '--plan');
        const [, answer] = await on.run(...asked, '--confirm', 'lab');
        await tick();
        const started = running(on);

        // When - it is made a server no longer, stopped by its owner, then enabled again
        await on.run('servers', 'disable', '--on', 'lab', '--yes');
        await on.run('machines', 'stop', 'lab', '--yes');
        const [, left] = await on.run(...asked, '--plan');
        await on.run(...asked, '--confirm', 'lab');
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

    test('testADisableIsTheLastWord: with a file that says on, it takes the yes back, says the file still asks, and a later commit that says on starts nothing', async () => {
        // Given - lab, kept, started, whose file says it is a server
        let line = 'extensions:\n  servers: on\n';
        const { on, tick } = await kept(100, { besides: followed(() => line) });
        await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
        await enable(on);
        await on.run('machines', 'start', 'lab');

        // When - it is disabled and crashes, and a commit takes the line away and another brings it back
        const [exit, disabled] = await on.run('servers', 'disable', '--on', 'lab', '--yes');
        crashed(on, 'lab');
        await tick();
        const first = running(on);
        line = '';
        await tick();
        line = 'extensions:\n  servers: on\n';
        await tick();
        const later = running(on);
        await enable(on);
        await tick();

        // Then - it is marked, kept by nobody, left stopped each time, and a new yes starts it
        const words = ['"server":true', '"kept":"unapproved"', 'still says `servers: on`'];
        expect([exit, words.filter((word) => !disabled.includes(word))]).toStrictEqual([0, []]);
        expect([first, later, running(on)]).toStrictEqual([['dev'], ['dev'], ['dev', 'lab']]);
    });

    test('testAnOffInTheFileEndsTheYes: an approved machine is not started while its file says off, nor once the file says on again', async () => {
        // Given - lab, approved and started, whose file says it is a server
        let line = 'extensions:\n  servers: on\n';
        const { on, tick } = await kept(100, { besides: followed(() => line) });
        await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
        await enable(on);
        await on.run('machines', 'start', 'lab');

        // When - the file says off and lab crashes, then it says on again
        line = 'extensions:\n  servers: off\n';
        crashed(on, 'lab');
        await tick();
        const off = running(on);
        line = 'extensions:\n  servers: on\n';
        await tick();
        const [, listed] = await on.run('servers', 'list', '--on', 'lab');

        // Then - the off beat the yes, then ended it
        expect([off, running(on), listed.includes('"kept":"unapproved"')]).toStrictEqual([
            ['dev'],
            ['dev'],
            true,
        ]);
    });

    test('testAnOffSeenOnAStoppedMachineEndsTheYes: a machine its owner stopped is looked at for its off too', async () => {
        // Given - lab, approved, started, then stopped by its owner
        let line = 'extensions:\n  servers: on\n';
        const { on, tick } = await kept(100, { besides: followed(() => line) });
        await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
        await enable(on);
        await on.run('machines', 'start', 'lab');
        const [halted] = await on.run('machines', 'stop', 'lab', '--yes');
        const down = running(on);
        const [, approved] = await on.run('servers', 'list', '--on', 'lab');

        // When - the file says off for one look, then on, and lab is started and crashes
        line = 'extensions:\n  servers: off\n';
        await tick();
        line = 'extensions:\n  servers: on\n';
        await on.run('machines', 'start', 'lab');
        const up = running(on);
        crashed(on, 'lab');
        await tick();
        const [, listed] = await on.run('servers', 'list', '--on', 'lab');

        // Then - its yes ended while it was stopped, so nothing brings it back
        expect([halted, down, approved.includes('unapproved')]).toStrictEqual([0, ['dev'], false]);
        expect([up, running(on), listed.includes('"kept":"unapproved"')]).toStrictEqual([
            ['dev', 'lab'],
            ['dev'],
            true,
        ]);
    });

    test('testASwitchTurnedOffEndsTheYes: turned off then on again before any look, it is a server nobody approved', async () => {
        // Given - lab, approved, started and crashed
        const { on, tick } = await kept();
        await enable(on);
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - its switch is turned off, then on, and the engine looks
        const off = await on.run('extensions', 'off', 'servers', '--machine', 'lab', '--yes');
        const again = await on.run('extensions', 'on', 'servers', '--machine', 'lab');
        await tick();

        // Then - it is left stopped
        expect([off[0], again[0], running(on)]).toStrictEqual([0, 0, ['dev']]);
    });

    // invariant: a yes given while the file said on has no switch of its own beside it: once the line is gone, no row of
    // the machine says the off that ends it, so the next turn does, before any look.
    test.each([
        ['for every machine', ['--all']],
        ['on that machine', ['--machine', 'lab']],
    ])(
        'testAnOffNoLookSawEndsTheYes: its line gone, then turned on %s, it is a server nobody approved',
        async (_where, reach) => {
            // Given - lab, approved and started while its file says it is a server
            let line = 'extensions:\n  servers: on\n';
            const { on, tick } = await kept(100, { besides: followed(() => line) });
            await on.run('machinefile', 'follow', '--on', 'lab', '@studio/lab');
            await enable(on);
            await on.run('machines', 'start', 'lab');

            // When - the line leaves the file, servers are turned on again before any look, lab crashes, and the engine looks
            line = '';
            const [again] = await on.run('extensions', 'on', 'servers', ...reach);
            crashed(on, 'lab');
            await tick();
            const [, listed] = await on.run('servers', 'list', '--on', 'lab');

            // Then - it is left stopped, a server that waits for a yes
            expect([again, running(on), listed.includes('"kept":"unapproved"')]).toStrictEqual([
                0,
                ['dev'],
                true,
            ]);
        },
    );

    test('testAMachineDeletedTakesItsYes: made again under its name, it is kept by nobody', async () => {
        // Given - lab, approved, and the image base
        const { on, tick } = await kept(100, {
            guests: { registry: 'base', resizes: true },
            laid: [
                { name: 'lab', running: false, whole: true },
                { name: 'base', recorded: false, running: false, whole: true },
            ],
        });
        await enable(on);
        const yes = async () => {
            const rows = await on.rows();
            return rows.filter((row) => row.key.endsWith('/kept')).length;
        };
        const before = await yes();

        // When - it is deleted, made again, marked with no yes, started, then crashes
        const said = [
            await on.run('machines', 'delete', 'lab', '--confirm', 'lab'),
            await on.run('machines', 'create', 'lab', '--image', 'base'),
        ];
        const after = await yes();
        said.push(
            await on.run('extensions', 'on', 'servers', '--machine', 'lab'),
            await on.run('machines', 'start', 'lab'),
        );
        crashed(on, 'lab');
        await tick();

        // Then - its yes went with it, and nothing starts the new one
        expect([said.map(([exit]) => exit), before, after, running(on)]).toStrictEqual([
            [0, 0, 0, 0],
            1,
            0,
            [],
        ]);
    });

    test('testAnEnableOnALowBatteryPromisesNoStart: the plan and the answer say what the start waits for, before any look', async () => {
        // Given - a Mac on battery at 12%, and lab, started by its owner then crashed
        const { on } = await kept(12);
        await on.run('machines', 'start', 'lab');
        crashed(on, 'lab');

        // When - an enable is foretold, then made
        const [, plan] = await on.run('servers', 'enable', '--on', 'lab', '--plan');
        const answer = await enable(on);

        // Then - neither says within a minute, and both say the battery
        const waits = 'this Mac is on its battery';
        expect(
            [plan, answer].map((one) => [one.includes('within a minute'), one.includes(waits)]),
        ).toStrictEqual([
            [false, true],
            [false, true],
        ]);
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
        await enable(on);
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
