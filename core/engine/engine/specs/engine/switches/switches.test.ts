import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { nowhere } from '../../../../host/calls.ts';
import { answerOf, composed, dumped, keysOf, listedOn, toldOf } from './__setup__/composed.ts';
import type { Ground } from './__setup__/composed.ts';
import { watched } from './__setup__/watcher.ts';

const none = (): Ground => ({ declared: '', follows: '' });

const exampleOnDev = 'machine/dev/example';

// value: what the probe's call answers on dev while it is off there: refused before it runs (plan amendment 159).
const probeOff = [2, '', 'engine.off: probe on dev'];

describe('switches', () => {
    test('testAnExtensionIsTurnedOffAndOnForOneMachine', async () => {
        // Given - the engine over the specimen and the probe, on the machine dev, before any switch
        const { run } = await composed(none());
        const before = [
            await listedOn(run, exampleOnDev),
            await answerOf(run, 'probe', 'turned', '--on', 'dev'),
        ];

        // When - example is turned off, then on, then the probe off, each read as it stands
        const off = await toldOf(run, 'extensions', 'off', 'example', '--machine', 'dev');
        const hidden = [await listedOn(run, exampleOnDev), await dumped(run)];
        const on = await toldOf(run, 'extensions', 'on', 'example', '--machine', 'dev');
        const shown = [await listedOn(run, exampleOnDev), await dumped(run)];
        await run('extensions', 'off', 'probe', '--machine', 'dev');
        const probe = await toldOf(run, 'probe', 'turned', '--on', 'dev');

        // Then - each switch answers, hides or lists the page, writes its row, and the probe off is refused its call
        expect(before).toStrictEqual([true, '{"on":true}']);
        expect([off, on]).toStrictEqual([
            [0, '{"extension":"example","machine":"dev","on":false}', ''],
            [0, '{"extension":"example","machine":"dev","on":true}', ''],
        ]);
        expect([hidden[0], shown[0]]).toStrictEqual([false, true]);
        expect([hidden[1], shown[1]].map((one) => keysOf(String(one)))).toStrictEqual([
            ['dev/example'],
            ['dev/example'],
        ]);
        expect(probe).toStrictEqual(probeOff);
    });

    test('testASwitchRefusesWhatItCannotTurn', async () => {
        // Given - the engine over the specimen and the probe
        const { run } = await composed(none());

        // When - a switch of what this build does not hold, of no machine, of a machine not there, of a brick of the core
        const refused = [
            await toldOf(run, 'extensions', 'off', 'absent', '--machine', 'dev'),
            await toldOf(run, 'extensions', 'off', 'example'),
            await toldOf(run, 'extensions', 'on', 'example', '--machine', 'lab'),
            await toldOf(run, 'extensions', 'off', 'permissions', '--machine', 'dev'),
        ];
        const unwritten = await dumped(run);

        // Then - each is refused in its words, and nothing was written
        expect(refused).toStrictEqual([
            [2, '', 'engine.no-extension: absent'],
            [2, '', 'engine.no-machine-named'],
            [2, '', 'extension.no-machine: lab'],
            [2, '', 'engine.no-extension: permissions'],
        ]);
        expect(unwritten).not.toContain('extensions.switches');
    });

    test('testTheFileAMachineFollowsSaysWhatIsOn', async () => {
        // Given - dev follows a file that turns example off, and names nothing else
        const { run } = await composed({ declared: '{"example":"off"}', follows: 'Machinefile' });
        const before = [
            await listedOn(run, exampleOnDev),
            await answerOf(run, 'probe', 'turned', '--on', 'dev'),
        ];

        // When - the owner switches what the file names, then what it does not name
        const named = await toldOf(run, 'extensions', 'on', 'example', '--machine', 'dev');
        const unwritten = await dumped(run);
        const other = await toldOf(run, 'extensions', 'off', 'probe', '--machine', 'dev');
        const after = [
            await toldOf(run, 'probe', 'turned', '--on', 'dev'),
            keysOf(await dumped(run)),
        ];

        // Then - the file hides example and leaves the probe on; what it names is refused with the line to write, the rest
        // written, and the probe off is refused its call (amendment 159)
        expect(before).toStrictEqual([false, '{"on":true}']);
        expect([named, other]).toStrictEqual([
            [2, '', 'engine.declared: Machinefile: example: on'],
            [0, '{"extension":"probe","machine":"dev","on":false}', ''],
        ]);
        expect(unwritten).not.toContain('extensions.switches');
        expect(after).toStrictEqual([probeOff, ['dev/probe']]);
    });

    test('testTheFileThenTheMemoryThenTheDefaultSayWhatIsOn', async () => {
        // Given - the probe turned off in the memory
        const on = none();
        const { run } = await composed(on);
        await run('extensions', 'off', 'probe', '--machine', 'dev');

        // When - dev follows a file that says each thing in turn, then the memory turns the probe on and the file names nothing
        const said: (readonly [number, string, string])[] = [];
        for (const declared of ['{"example":"off"}', '{"probe":"on"}', '{"probe":"off"}']) {
            on.follows = 'Machinefile';
            on.declared = declared;
            said.push(await toldOf(run, 'probe', 'turned', '--on', 'dev'));
        }
        on.follows = '';
        await run('extensions', 'on', 'probe', '--machine', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{}';
        said.push(await toldOf(run, 'probe', 'turned', '--on', 'dev'));
        const listed = await listedOn(run, exampleOnDev);

        // Then - the file wins where it names the probe, the memory where it does not, the probe off refused its call
        // (amendment 159), and example, never turned, is listed
        const probeOn = [0, '{"on":true}', ''];
        expect(said).toStrictEqual([probeOff, probeOn, probeOff, probeOn]);
        expect(listed).toBe(true);
    });

    test('testTheKeyOfAFileIsPlannedWithNoStep', async () => {
        // Given - the key `extensions` the engine gives the file, and a machine that follows a file holding no switch
        const { key } = await composed(none());
        const { run } = await composed({ declared: '{"example":"maybe"}', follows: 'Machinefile' });

        // When - the key plans each document, and the switch of what the file names is asked
        const planned: (readonly [number, string])[] = [];
        for (const wanted of [
            '{"example":"off","probe":"on"}',
            '{"absent":"on"}',
            '{"example":"maybe"}',
            '["example"]',
        ]) {
            try {
                const steps = await key().plan?.(background(), nowhere, wanted);
                planned.push([steps?.length ?? 0, '']);
            } catch (error) {
                planned.push([0, error instanceof Error ? error.message : String(error)]);
            }
        }
        const switched = await toldOf(run, 'extensions', 'off', 'example', '--machine', 'dev');

        // Then - no step, and what is wrong refused whole by its first name, the switch too
        expect(
            planned.map(([steps, said]) => [steps, said.split(': json')[0] ?? '']),
        ).toStrictEqual([
            [0, ''],
            [0, 'engine.bad-switches: absent: no extension of this build'],
            [0, 'engine.bad-switches: example: maybe'],
            [0, 'engine.bad-switches: extensions'],
        ]);
        expect(switched).toStrictEqual([2, '', 'engine.bad-switches: example: maybe']);
    });

    test('testAnExtensionMarkedOptIsOffUntilItIsTurnedOn', async () => {
        // Given - the chosen probe, marked opt
        const on = none();
        const { run } = await composed(on);
        const before = await answerOf(run, 'chosen', 'turned', '--on', 'dev');

        // When - its owner turns it on, then a file turns it off over the memory
        const turned = await toldOf(run, 'extensions', 'on', 'chosen', '--machine', 'dev');
        const switched = await answerOf(run, 'chosen', 'turned', '--on', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{"chosen":"off"}';
        const filed = await answerOf(run, 'chosen', 'turned', '--on', 'dev');

        // Then - off before any switch, on once turned, off once the file says so
        expect(turned[0]).toBe(0);
        expect([before, switched, filed]).toStrictEqual([
            '{"on":false}',
            '{"on":true}',
            '{"on":false}',
        ]);
    });

    test('testAnExtensionTurnsItsOwnSwitchOnceTheMachineIsNamed', async () => {
        // Given - the chosen probe, which turns its own switch, asked with no word, with --yes, and another machine's name
        const on = none();
        const { run } = await composed(on);
        const refused = [
            await toldOf(run, 'chosen', 'enable', '--on', 'dev'),
            await toldOf(run, 'chosen', 'enable', '--on', 'dev', '--yes'),
            await toldOf(run, 'chosen', 'enable', '--on', 'dev', '--confirm', 'lab'),
        ];
        const unwritten = await dumped(run);

        // When - it is asked with the machine's name typed again, then again once its owner turned it off and dev follows a file that names it
        const enabled = await toldOf(run, 'chosen', 'enable', '--on', 'dev', '--confirm', 'dev');
        const turned = [
            await answerOf(run, 'chosen', 'turned', '--on', 'dev'),
            keysOf(await dumped(run)),
        ];
        await run('extensions', 'off', 'chosen', '--machine', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{"chosen":"off"}';
        const decided = await toldOf(run, 'chosen', 'enable', '--on', 'dev', '--confirm', 'dev');
        on.follows = '';
        const kept = await answerOf(run, 'chosen', 'turned', '--on', 'dev');

        // Then - the refusals wrote nothing, the name typed again turned it on in one row, and the file's name is answered where it decides
        expect(
            refused.map(([exit, , said]) => [exit !== 0, said.split(':')[0] ?? '']),
        ).toStrictEqual([
            [true, 'confirmation.name-needed'],
            [true, 'command.bad-usage'],
            [true, 'confirmation.mismatch'],
        ]);
        expect([refused[0]?.[2], unwritten.includes('extensions.switches')]).toStrictEqual([
            'confirmation.name-needed: the machine, which the probe now reaches',
            false,
        ]);
        expect([enabled, turned]).toStrictEqual([
            [0, '{"file":""}', ''],
            ['{"on":true}', ['dev/chosen']],
        ]);
        expect([decided, kept]).toStrictEqual([[0, '{"file":"Machinefile"}', ''], '{"on":false}']);
    });

    test('a switch widens no grant: a part granted nothing reaches no more once its owner turns it on', async () => {
        // Given - a part granted nothing, off until it is turned on, which runs a command on the machine it is asked of
        const { run } = await composed(none());

        // When - it is asked off, then turned on by its owner and asked again
        const off = await toldOf(run, 'reach', 'run', '--on', 'dev');
        const switched = await toldOf(run, 'extensions', 'on', 'reach', '--machine', 'dev');
        const on = await toldOf(run, 'reach', 'run', '--on', 'dev');

        // Then - the switch answers, and both asks are refused by the grant it lacks, the command never run
        expect(switched[0]).toBe(0);
        expect([off, on]).toStrictEqual([
            [1, '', 'extension.not-granted: reach: run-on-machine'],
            [1, '', 'extension.not-granted: reach: run-on-machine'],
        ]);
    });

    test('an extension that turns its own switch on a machine that is not there is refused, and writes no row', async () => {
        // Given - the chosen probe, which turns its own switch
        const { run } = await composed(none());

        // When - it is asked on lab, which the space does not give, its name typed again
        const told = await toldOf(run, 'chosen', 'enable', '--on', 'lab', '--confirm', 'lab');
        const kept = keysOf(await dumped(run));

        // Then - the machine is refused before the extension hears of it, and nothing is written
        expect([told, kept]).toStrictEqual([[2, '', 'extension.no-machine: lab'], []]);
    });

    test('the far calls of the engine over its parts are the needs alone: no switch and no call of a part is far', async () => {
        // Given - the engine over the specimen and the probes
        const { calls } = await composed(none());

        // When - its far calls are read
        const far = calls.filter((one) => one.meta().far).map((one) => one.meta().name);

        // Then - the two reads of the needs, and nothing else
        expect(far.toSorted()).toStrictEqual(['needs.list', 'needs.show']);
    });

    test('a switch that cannot be read lists the page, since the tree never fails on what could not be read', async () => {
        // Given - dev follows a file whose key `extensions` holds no switch
        const { run } = await composed({ declared: '{"example":"maybe"}', follows: 'Machinefile' });

        // When - the tree is read
        const listed = await listedOn(run, exampleOnDev);

        // Then - the page of example is listed on dev
        expect(listed).toBe(true);
    });

    test('a switch of a part reaches nothing the part holds: one row of the memory is all it writes', async () => {
        // Given - the engine over the specimen, its memory as it opened
        const { run } = await composed(none());
        const before = keysOf(await dumped(run));

        // When - example is turned off, then on, for dev
        await run('extensions', 'off', 'example', '--machine', 'dev');
        await run('extensions', 'on', 'example', '--machine', 'dev');
        const after = keysOf(await dumped(run));

        // Then - the dump differs by the one row of the switch alone
        expect([before, after]).toStrictEqual([[], ['dev/example']]);
    });

    test('a beat runs no job of an extension switched off on the machine, nor of one that does not run on its kind', async () => {
        // Given - the engine over the specimen and a part of This Mac alone, example turned off for dev
        const { run } = await composed(none());
        await run('extensions', 'off', 'example', '--machine', 'dev');

        // When - dev is beaten, then example is turned on again and dev beaten again
        const off = await toldOf(run, 'engine', 'beat', 'dev');
        const quiet = keysOf(await dumped(run));
        await run('extensions', 'on', 'example', '--machine', 'dev');
        const on = await toldOf(run, 'engine', 'beat', 'dev');
        const greeted = keysOf(await dumped(run));

        // Then - off, example runs no job and keeps nothing but its switch; on, it greets and keeps it; local never runs
        expect([off, quiet]).toStrictEqual([
            [0, '{"machine":"dev","jobs":["watcher.watch"]}', ''],
            ['dev/example'],
        ]);
        expect(on).toStrictEqual([
            0,
            '{"machine":"dev","jobs":["example.greet","watcher.watch"]}',
            '',
        ]);
        expect(greeted.length).toBeGreaterThan(1);
    });

    test('the engine’s own clock beats a machine whose page was read every 2 s, and not one whose extension is off', async () => {
        // Given - the engine over the specimen, dev's page of example read, then example turned off for dev
        const { beats, run } = await composed(none());
        await beats.tick(background(), 0);
        await run('pages', 'read', exampleOnDev);
        await beats.tick(background(), 2000);
        const once = keysOf(await dumped(run));
        await run('extensions', 'off', 'example', '--machine', 'dev');
        const turned = keysOf(await dumped(run));

        // When - the clock ticks again 2 s later
        await beats.tick(background(), 4000);
        const after = keysOf(await dumped(run));

        // Then - the first tick greeted dev once, and once off, the next kept nothing more
        expect(once.length).toBeGreaterThan(0);
        expect(after).toStrictEqual(turned);
    });

    test('a switch off is absent and idle: its check is not read, its job not run by the clock, and what it holds is let go once', async () => {
        // Given - the engine over a part that watches dev, its page read, dev beaten once and what needs the owner listed
        const { beats, run } = await composed(none());
        await beats.tick(background(), 0);
        await run('pages', 'read', exampleOnDev);
        await beats.tick(background(), 2000);
        await run('needs', 'list');
        const on = [...watched];

        // When - the part is turned off for dev, then the clock ticks twice and the needs are listed again
        watched.splice(0);
        const off = await toldOf(run, 'extensions', 'off', 'watcher', '--machine', 'dev');
        await run('pages', 'read', exampleOnDev);
        await beats.tick(background(), 4000);
        await beats.tick(background(), 6000);
        await run('needs', 'list');

        // Then - on, its job ran and its check was read; off, it let go what it held once, and nothing of it ran since
        expect(on).toStrictEqual(['job dev', 'check dev']);
        expect([off[0], watched]).toStrictEqual([0, ['leaves dev']]);
    });

    test('an extension switched off refuses its pages and its calls on the machine, This Mac included, engine.off, and answers again once on', async () => {
        // Given - the engine over the specimen and the probe, example and the probe turned off for dev and for This Mac
        const { run } = await composed(none());
        for (const machine of ['dev', thisMac]) {
            await run('extensions', 'off', 'example', '--machine', machine);
            await run('extensions', 'off', 'probe', '--machine', machine);
        }

        // When - example's page of dev and the probe's call on each machine are asked, then the probe turned on for dev
        const page = await toldOf(run, 'pages', 'read', exampleOnDev);
        const calls = [
            await toldOf(run, 'probe', 'turned', '--on', 'dev'),
            await toldOf(run, 'probe', 'turned', '--on', thisMac),
        ];
        await run('extensions', 'on', 'probe', '--machine', 'dev');
        const again = await toldOf(run, 'probe', 'turned', '--on', 'dev');

        // Then - each is refused before it runs, naming the extension and the machine, the page drawn unread by the
        // refusal as a page draws every refusal of its call, and the probe on answers
        expect(page[1]).toContain('"marked":"engine.off"');
        expect(calls).toStrictEqual([probeOff, [2, '', `engine.off: probe on ${thisMac}`]]);
        expect(again).toStrictEqual([0, '{"on":true}', '']);
    });

    test('an extension marked opt answers its calls while it is off, since its calls are what turns it on', async () => {
        // Given - the engine over the chosen probe, off on dev until its owner turns it on
        const { run } = await composed(none());

        // When - its call is asked on dev
        const told = await toldOf(run, 'chosen', 'turned', '--on', 'dev');

        // Then - it answers that it is off
        expect(told).toStrictEqual([0, '{"on":false}', '']);
    });
});
