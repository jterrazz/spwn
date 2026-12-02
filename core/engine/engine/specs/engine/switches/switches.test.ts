import { background } from '../../../../../kernel/confirmation/context.ts';
import { nowhere } from '../../../../host/calls.ts';
import { composed, listedOn } from './__setup__/composed.ts';
import type { Ground } from './__setup__/composed.ts';

const none = (): Ground => ({ declared: '', follows: '' });

describe('switches', () => {
    test('testAnExtensionIsTurnedOffAndOnForOneMachine', async () => {
        // Given - the engine over the specimen and the probe, on the machine dev
        const { run } = await composed(none());

        // Then - before any switch, the page of example is listed on dev and the probe is on there
        expect(await listedOn(run, 'machine/dev/example')).toBe(true);
        expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe('{"on":true}');

        // When - example is turned off, then on, for dev
        for (const [args, answer, listed] of [
            [['extensions', 'off', 'example', '--machine', 'dev'], '{"extension":"example","machine":"dev","on":false}', false],
            [['extensions', 'on', 'example', '--machine', 'dev'], '{"extension":"example","machine":"dev","on":true}', true],
        ] as const) {
            const [exit, answered, refused] = await run(...args);

            // Then - each answers the switch, lists or hides the page, and writes the one row of the memory
            expect([exit, answered, refused]).toStrictEqual([0, answer, '']);
            expect(await listedOn(run, 'machine/dev/example')).toBe(listed);
            const [, dumped] = await run('memory', 'dump');
            expect(dumped).toContain('"store":"extensions.switches"');
            expect(dumped).toContain('"key":"dev/example"');
        }

        // Then - the probe turned off is told so by its handle
        await run('extensions', 'off', 'probe', '--machine', 'dev');
        expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe('{"on":false}');
    });

    test('testASwitchRefusesWhatItCannotTurn', async () => {
        // Given - the engine over the specimen and the probe
        const { run } = await composed(none());

        // When - a switch of what this build does not hold, of no machine, of a machine not there, and of a brick of the core
        for (const [args, said] of [
            [['extensions', 'off', 'absent', '--machine', 'dev'], 'engine.no-extension: absent'],
            [['extensions', 'off', 'example'], 'engine.no-machine-named'],
            [['extensions', 'on', 'example', '--machine', 'lab'], 'extension.no-machine: lab'],
            [['extensions', 'off', 'permissions', '--machine', 'dev'], 'engine.no-extension: permissions'],
        ] as const) {
            const [exit, , refused] = await run(...args);

            // Then - each is refused in its words
            expect([exit, refused]).toStrictEqual([2, said]);
        }

        // Then - nothing was written
        expect((await run('memory', 'dump'))[1]).not.toContain('extensions.switches');
    });

    test('testTheFileAMachineFollowsSaysWhatIsOn', async () => {
        // Given - dev follows a file that turns example off
        const { run } = await composed({ declared: '{"example":"off"}', follows: 'Machinefile' });

        // Then - the file hides the page of example, and leaves the probe it does not name on
        expect(await listedOn(run, 'machine/dev/example')).toBe(false);
        expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe('{"on":true}');

        // When - the owner switches what the file names
        const [exit, , refused] = await run('extensions', 'on', 'example', '--machine', 'dev');

        // Then - it is refused with the line to write, and nothing is written
        expect([exit, refused]).toStrictEqual([2, 'engine.declared: Machinefile: example: on']);
        expect((await run('memory', 'dump'))[1]).not.toContain('extensions.switches');

        // When - the owner switches what the file does not name
        const off = await run('extensions', 'off', 'probe', '--machine', 'dev');

        // Then - it is written, and the handle says it
        expect(off).toStrictEqual([0, '{"extension":"probe","machine":"dev","on":false}', '']);
        expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe('{"on":false}');
        expect((await run('memory', 'dump'))[1]).toContain('"key":"dev/probe"');
    });

    test('testTheFileThenTheMemoryThenTheDefaultSayWhatIsOn', async () => {
        // Given - the probe turned off in the memory
        const on = none();
        const { run } = await composed(on);
        await run('extensions', 'off', 'probe', '--machine', 'dev');

        // When - dev follows a file that says each thing in turn
        for (const [declared, answer] of [
            ['{"example":"off"}', '{"on":false}'],
            ['{"probe":"on"}', '{"on":true}'],
            ['{"probe":"off"}', '{"on":false}'],
        ] as const) {
            on.follows = 'Machinefile';
            on.declared = declared;

            // Then - the file wins where it names the probe, the memory where it does not
            expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe(answer);
        }

        // When - the memory turns the probe on again, and the file names nothing
        on.follows = '';
        await run('extensions', 'on', 'probe', '--machine', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{}';

        // Then - the probe is on, and example, never turned, is listed
        expect((await run('probe', 'turned', '--on', 'dev'))[1]).toBe('{"on":true}');
        expect(await listedOn(run, 'machine/dev/example')).toBe(true);
    });

    test('testTheKeyOfAFileIsPlannedWithNoStep', async () => {
        // Given - the key `extensions` the engine gives the file
        const { key } = await composed(none());

        // When - it plans each document
        for (const [wanted, said] of [
            ['{"example":"off","probe":"on"}', ''],
            ['{"absent":"on"}', 'engine.bad-switches: absent: no extension of this build'],
            ['{"example":"maybe"}', 'engine.bad-switches: example: maybe'],
            ['["example"]', 'engine.bad-switches: extensions'],
        ] as const) {
            let steps = 0;
            let refused = '';
            try {
                steps = (await key().plan?.(background(), nowhere, wanted))?.length ?? 0;
            } catch (error) {
                refused = error instanceof Error ? error.message : String(error);
            }

            // Then - no step, and what is wrong refused whole by its first name
            expect([steps, refused.startsWith(said), refused === '']).toStrictEqual([0, true, said === '']);
        }

        // Then - a file that holds what is no switch refuses the switch of what it names
        const { run } = await composed({ declared: '{"example":"maybe"}', follows: 'Machinefile' });
        const [exit, , refused] = await run('extensions', 'off', 'example', '--machine', 'dev');
        expect([exit, refused]).toStrictEqual([2, 'engine.bad-switches: example: maybe']);
    });

    test('testAnExtensionMarkedOptIsOffUntilItIsTurnedOn', async () => {
        // Given - the chosen probe, marked opt
        const on = none();
        const { run } = await composed(on);

        // Then - it is off before any switch
        expect((await run('chosen', 'turned', '--on', 'dev'))[1]).toBe('{"on":false}');

        // When - its owner turns it on
        expect((await run('extensions', 'on', 'chosen', '--machine', 'dev'))[0]).toBe(0);

        // Then - it is on, until a file turns it off over the memory
        expect((await run('chosen', 'turned', '--on', 'dev'))[1]).toBe('{"on":true}');
        on.follows = 'Machinefile';
        on.declared = '{"chosen":"off"}';
        expect((await run('chosen', 'turned', '--on', 'dev'))[1]).toBe('{"on":false}');
    });

    test('testAnExtensionTurnsItsOwnSwitchOnceTheMachineIsNamed', async () => {
        // Given - the chosen probe, which turns its own switch
        const on = none();
        const { run } = await composed(on);

        // When - it is asked with no word, with --yes, and with the name of another machine
        for (const [args, said] of [
            [['chosen', 'enable', '--on', 'dev'], 'confirmation.name-needed: the machine, which the probe now reaches'],
            [['chosen', 'enable', '--on', 'dev', '--yes'], 'command.bad-usage'],
            [['chosen', 'enable', '--on', 'dev', '--confirm', 'lab'], 'confirmation.mismatch: lab'],
        ] as const) {
            const [exit, , refused] = await run(...args);

            // Then - each is refused, and nothing is written
            expect([exit !== 0, refused.startsWith(said)]).toStrictEqual([true, true]);
        }
        expect((await run('memory', 'dump'))[1]).not.toContain('extensions.switches');

        // When - it is asked with the machine's name typed again
        const enabled = await run('chosen', 'enable', '--on', 'dev', '--confirm', 'dev');

        // Then - it turned itself on, in one row of the memory
        expect(enabled).toStrictEqual([0, '{"file":""}', '']);
        expect((await run('chosen', 'turned', '--on', 'dev'))[1]).toBe('{"on":true}');
        expect((await run('memory', 'dump'))[1]).toContain('"key":"dev/chosen"');

        // When - its owner turns it off, and dev follows a file that names it
        await run('extensions', 'off', 'chosen', '--machine', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{"chosen":"off"}';
        const decided = await run('chosen', 'enable', '--on', 'dev', '--confirm', 'dev');

        // Then - the file's name is answered, and the switch is not written
        expect(decided).toStrictEqual([0, '{"file":"Machinefile"}', '']);
        on.follows = '';
        expect((await run('chosen', 'turned', '--on', 'dev'))[1]).toBe('{"on":false}');
    });

    test('a switch widens no grant: a part turned on reaches no more than it declared, and turned off its call reaches nothing new', async () => {
        // Given - a part granted nothing, which runs a command on the machine it is asked of
        const { run } = await composed(none());

        // When - it is asked off, then turned on by its owner and asked again
        const off = await run('reach', 'run', '--on', 'dev');
        const switched = await run('extensions', 'on', 'reach', '--machine', 'dev');
        const on = await run('reach', 'run', '--on', 'dev');

        // Then - the switch answers, and both asks are refused by the grant it lacks, the command never run
        expect(switched[0]).toBe(0);
        expect([off[0], off[2]]).toStrictEqual([1, 'extension.not-granted: reach: run-on-machine']);
        expect([on[0], on[2]]).toStrictEqual([1, 'extension.not-granted: reach: run-on-machine']);
    });

    test('a switch of a part reaches nothing the part holds: one row of the memory is all it writes', async () => {
        // Given - the engine over the specimen, its memory empty
        const { run } = await composed(none());
        const before = (await run('memory', 'dump'))[1];

        // When - example is turned off, then on, for dev
        await run('extensions', 'off', 'example', '--machine', 'dev');
        await run('extensions', 'on', 'example', '--machine', 'dev');

        // Then - the dump differs by the one row of the switch alone
        const after = (await run('memory', 'dump'))[1];
        const keys = (dumped: string): readonly string[] =>
            [...dumped.matchAll(/"key":"([^"]*)"/gu)].map((one) => one[1] ?? '');
        expect(keys(after).filter((one) => !keys(before).includes(one))).toStrictEqual([
            'dev/example',
        ]);
        expect(keys(before).filter((one) => !keys(after).includes(one))).toStrictEqual([]);
    });
});
